<#
.SYNOPSIS
    GAP-005 emulator prerequisites checker. Reports only; installs and changes nothing.

.DESCRIPTION
    Checks the tools and configuration the Firestore emulator suite needs, against the versions this
    repository actually pins in .github/workflows/ci.yml -- not against guessed versions.

    This script:
      * runs no installer and no package manager;
      * writes no file, sets no environment variable, changes no registry value;
      * never authenticates to Firebase and never reads a credential.

    Exit code 0 = every prerequisite present. Exit code 1 = at least one FAIL or MISSING.

.PARAMETER RepoRoot
    Repository root. Defaults to the parent of this script's directory.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\windows\Check-EmulatorPrerequisites.ps1
#>
[CmdletBinding()]
param(
    [string]$RepoRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
)

$ErrorActionPreference = 'Continue'

# --- Versions pinned by the repository (source of truth, not guesses) ----------------------------
#   java 21  : .github/workflows/ci.yml  actions/setup-java   java-version: "21" (temurin)
#   node 22  : .github/workflows/ci.yml  actions/setup-node   node-version: "22"
#   firebase : .github/workflows/ci.yml  npm install ... firebase-tools@13
#   firestore: firebase.json             emulators.firestore.port 8080
$RequiredJavaMajor   = 21
$RequiredNodeMajor   = 22
$RequiredFirebase    = 13
$MinimumNpmMajor     = 10
$RequiredFirestorePort = 8080
$EmulatorProjectId   = 'demo-skills-exchange'

$script:Results = @()

function Add-Result {
    param([string]$Name, [string]$Status, [string]$Detail)
    $script:Results += [pscustomobject]@{ Check = $Name; Status = $Status; Detail = $Detail }
}

function Invoke-Safely {
    <#  Runs a command and returns its combined output; returns $null if the command is absent. #>
    param([string]$Exe, [string[]]$Arguments)
    if (-not (Get-Command $Exe -ErrorAction SilentlyContinue)) { return $null }
    try {
        $out = & $Exe @Arguments 2>&1 | Out-String
        return $out.Trim()
    } catch {
        return $null
    }
}

Write-Host ''
Write-Host 'GAP-005 Firestore emulator prerequisites' -ForegroundColor Cyan
Write-Host 'Repository pins: Java 21 (temurin) / Node 22 / firebase-tools@13 / firestore port 8080'
Write-Host ''

# --- Java ----------------------------------------------------------------------------------------
$javaOut = Invoke-Safely -Exe 'java' -Arguments @('-version')
if ($null -eq $javaOut) {
    Add-Result 'java' 'MISSING' 'java is not on PATH. Install Temurin JDK 21 and reopen the shell.'
} else {
    # `java -version` writes to stderr; both streams are captured above.
    $m = [regex]::Match($javaOut, 'version "(\d+)(?:\.(\d+))?')
    if (-not $m.Success) {
        Add-Result 'java' 'FAIL' "Could not parse a version from: $($javaOut -replace '\s+', ' ')"
    } else {
        $major = [int]$m.Groups[1].Value
        # Java 8 and earlier report "1.8"; 9+ report the real major.
        if ($major -eq 1 -and $m.Groups[2].Success) { $major = [int]$m.Groups[2].Value }
        if ($major -eq $RequiredJavaMajor) {
            Add-Result 'java' 'PASS' "Java $major (requires $RequiredJavaMajor)"
        } elseif ($major -gt $RequiredJavaMajor) {
            Add-Result 'java' 'PASS' "Java $major (newer than the pinned $RequiredJavaMajor; CI pins $RequiredJavaMajor)"
        } else {
            Add-Result 'java' 'FAIL' "Java $major found; the emulator needs $RequiredJavaMajor or newer."
        }
    }
}

# --- Node ----------------------------------------------------------------------------------------
$nodeOut = Invoke-Safely -Exe 'node' -Arguments @('--version')
if ($null -eq $nodeOut) {
    Add-Result 'node' 'MISSING' 'node is not on PATH. Install Node.js 22.'
} else {
    $nm = [regex]::Match($nodeOut, 'v(\d+)')
    if (-not $nm.Success) {
        Add-Result 'node' 'FAIL' "Could not parse: $nodeOut"
    } else {
        $nmajor = [int]$nm.Groups[1].Value
        if ($nmajor -eq $RequiredNodeMajor) {
            Add-Result 'node' 'PASS' "Node $($nodeOut.Trim()) (pinned $RequiredNodeMajor)"
        } else {
            Add-Result 'node' 'FAIL' "Node $($nodeOut.Trim()) found; CI pins $RequiredNodeMajor."
        }
    }
}

# --- npm -----------------------------------------------------------------------------------------
$npmOut = Invoke-Safely -Exe 'npm' -Arguments @('--version')
if ($null -eq $npmOut) {
    Add-Result 'npm' 'MISSING' 'npm is not on PATH (it ships with Node.js).'
} else {
    $pm = [regex]::Match($npmOut, '(\d+)\.')
    if ($pm.Success -and [int]$pm.Groups[1].Value -ge $MinimumNpmMajor) {
        Add-Result 'npm' 'PASS' "npm $($npmOut.Trim()) (ships with Node $RequiredNodeMajor)"
    } else {
        Add-Result 'npm' 'FAIL' "npm $($npmOut.Trim()) is older than $MinimumNpmMajor."
    }
}

# --- firebase-tools ------------------------------------------------------------------------------
# CI installs it locally (`npm install --no-save firebase-tools@13`) rather than globally, so a
# local install in functions/ is the expected state. A global one is accepted but reported.
$localCli = Join-Path $RepoRoot 'functions/node_modules/firebase-tools/package.json'
$globalOut = Invoke-Safely -Exe 'firebase' -Arguments @('--version')

$fbVersion = $null
$fbWhere = $null
if (Test-Path $localCli) {
    try {
        $fbVersion = (Get-Content $localCli -Raw | ConvertFrom-Json).version
        $fbWhere = 'functions/node_modules (local)'
    } catch { }
}
if ($null -eq $fbVersion -and $null -ne $globalOut) {
    $gm = [regex]::Match($globalOut, '(\d+)\.(\d+)\.(\d+)')
    if ($gm.Success) { $fbVersion = $gm.Value; $fbWhere = 'global (PATH)' }
}

if ($null -eq $fbVersion) {
    Add-Result 'firebase-tools' 'MISSING' "Not installed. Run (in functions/): npm install --no-save --no-audit --no-fund firebase-tools@$RequiredFirebase"
} else {
    $fmajor = [int]([regex]::Match($fbVersion, '^(\d+)').Groups[1].Value)
    if ($fmajor -eq $RequiredFirebase) {
        Add-Result 'firebase-tools' 'PASS' "$fbVersion from $fbWhere (pinned $RequiredFirebase)"
    } else {
        Add-Result 'firebase-tools' 'FAIL' "$fbVersion from $fbWhere; CI pins @$RequiredFirebase. The Storage emulator needs @15, the Firestore one does not."
    }
}

# --- Repository configuration --------------------------------------------------------------------
$firebaseJson = Join-Path $RepoRoot 'firebase.json'
if (-not (Test-Path $firebaseJson)) {
    Add-Result 'firebase.json' 'MISSING' "No firebase.json at $firebaseJson"
} else {
    try {
        $cfg = Get-Content $firebaseJson -Raw | ConvertFrom-Json
        $port = $cfg.emulators.firestore.port
        if ($null -eq $port) {
            Add-Result 'firestore config' 'FAIL' 'firebase.json has no emulators.firestore block.'
        } elseif ([int]$port -eq $RequiredFirestorePort) {
            Add-Result 'firestore config' 'PASS' "emulators.firestore.port = $port, matching the harness default 127.0.0.1:$RequiredFirestorePort"
        } else {
            Add-Result 'firestore config' 'FAIL' "emulators.firestore.port = $port, but the harness expects $RequiredFirestorePort unless FIRESTORE_EMULATOR_HOST is set."
        }
    } catch {
        Add-Result 'firestore config' 'FAIL' "firebase.json could not be parsed: $($_.Exception.Message)"
    }
}

$handlers = Join-Path $RepoRoot 'functions/test/handlers.emulator.mjs'
if (Test-Path $handlers) {
    Add-Result 'emulator harness' 'PASS' 'functions/test/handlers.emulator.mjs present'
} else {
    Add-Result 'emulator harness' 'MISSING' 'functions/test/handlers.emulator.mjs not found'
}

$buildIndex = Join-Path $RepoRoot 'functions/lib/index.js'
if (Test-Path $buildIndex) {
    Add-Result 'compiled build' 'PASS' 'functions/lib/index.js present (run npm run build in functions/ if stale)'
} else {
    Add-Result 'compiled build' 'MISSING' 'functions/lib/index.js absent. The tests import the compiled output: run npm run build in functions/'
}

# --- Port availability (reported, not enforced) ---------------------------------------------------
$portInUse = $null
try {
    $portInUse = Get-NetTCPConnection -LocalPort $RequiredFirestorePort -State Listen -ErrorAction SilentlyContinue
} catch { }
if ($portInUse) {
    Add-Result 'port availability' 'FAIL' "Port $RequiredFirestorePort is already in use. A previous emulator may still be running."
} else {
    Add-Result 'port availability' 'PASS' "Port $RequiredFirestorePort is free"
}

# --- Safety: no production project may be the default ---------------------------------------------
# .firebaserc is TRACKED in this repository and names a real project as `default`. Any emulator
# command that omits --project would fall back to it, so this is a hard gate, not a note.
$rcPath = Join-Path $RepoRoot '.firebaserc'
if (Test-Path $rcPath) {
    try {
        $rc = Get-Content $rcPath -Raw | ConvertFrom-Json
        $defaultProject = $rc.projects.default
        if ($defaultProject -like 'demo-*') {
            Add-Result 'project isolation' 'PASS' "default project is $defaultProject (demo-only)"
        } else {
            Add-Result 'project isolation' 'FAIL' ".firebaserc default is '$defaultProject', which is NOT a demo-* project. Every command MUST pass --project $EmulatorProjectId explicitly."
        }
    } catch {
        Add-Result 'project isolation' 'FAIL' '.firebaserc could not be parsed.'
    }
} else {
    Add-Result 'project isolation' 'PASS' 'No .firebaserc, so no project can be selected by default.'
}

# --- Report ----------------------------------------------------------------------------------------
$script:Results | Format-Table -AutoSize -Wrap | Out-String | Write-Host

$failed = $script:Results | Where-Object { $_.Status -in @('FAIL', 'MISSING') }
if ($failed.Count -eq 0) {
    Write-Host 'RESULT: all prerequisites PASS' -ForegroundColor Green
    Write-Host "Next: follow docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md"
    exit 0
} else {
    Write-Host "RESULT: $($failed.Count) prerequisite(s) FAIL or MISSING" -ForegroundColor Yellow
    foreach ($f in $failed) {
        Write-Host ("  - {0}: {1}" -f $f.Check, $f.Detail) -ForegroundColor Yellow
    }
    Write-Host ''
    Write-Host 'This script changed nothing. See docs/qa/GAP5_WINDOWS_EMULATOR_SETUP.md for the install steps.'
    exit 1
}
