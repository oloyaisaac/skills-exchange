#!/usr/bin/env node
/**
 * High-confidence secret scan used by CI and locally.
 *
 * This is not a replacement for a provider-backed scanner (GitHub secret scanning); it catches the
 * credential shapes that have actually appeared in this repository: historical SMS keys, Google
 * API keys, GitHub tokens and private-key blocks.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".git", "build", ".gradle", "lib", "dist", "coverage"]);
const PATTERNS = [
  // A FULL key. `atsk_` + 32 or more characters is a historically exposed credential shape.
  ["historical SMS key", /atsk_[A-Za-z0-9]{32,}/g],
  // A PARTIAL key, which is a different failure and used to slip through. A document that quotes
  // the first four and last four characters of a real key -- `atsk_b3bc...aeb8` -- is reporting a
  // credential it should have elided. It is not itself usable, but it identifies which key leaked,
  // and a report is the one place a value gets copy-pasted out of. The allowance for the elided
  // form (`atsk_...`) is deliberate: naming the PROVIDER is not leaking the key.
  ["historical SMS key fragment", /atsk_(?![.…*]{3})[A-Za-z0-9]{4,}/g],
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/g],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9]{30,}/g],
  ["Private key block", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
];
// `google-services.json` ships Firebase client configuration. Its API key is a CLIENT identifier that
// is compiled into every APK, so calling it a secret is theatre -- but the file USED to be exempted
// as a whole, and a file-level exemption covers everything anybody types into the file later. That
// was demonstrated, not guessed: appending a well-formed `atsk_` value to the tracked config and
// running this scan produced "Secret scan passed", while the same value anywhere else was caught.
// The exemption is now the known client-identifier VALUES, read from the tracked file itself, so a
// real secret written into that file is still found.
const ALLOW_FILE = /(?:^|\/)(package-lock\.json|\.env\.example|ui-now-activity[^/]*\.txt)$/;

/** Token values that are public by design, read from the config rather than hard-coded: a hard-coded
 *  copy would rot the moment the key is rotated and then silently stop exempting it, turning CI red
 *  on a correct tree. */
function allowedTokenValues() {
  const values = new Set();
  try {
    const config = JSON.parse(fs.readFileSync(path.join(ROOT, "app", "google-services.json"), "utf8"));
    for (const client of config?.client ?? []) {
      for (const entry of client?.api_key ?? []) {
        if (typeof entry?.current_key === "string") values.add(entry.current_key);
      }
    }
  } catch {
    // No config, or unreadable: nothing is exempt. Fail closed.
  }
  return values;
}

const ALLOWED_VALUES = allowedTokenValues();
const SKIP_EXT = /\.(apk|aab|jar|png|jpe?g|webp|gif|zip|so|dex)$/i;
// This file necessarily contains every pattern it searches for, so it must not scan itself. That is
// not an exemption for a secret -- the file holds regexes, not credentials -- and it is scoped to
// this one path rather than to a directory.
const SELF = path.join(ROOT, "scripts", "secret_scan.mjs");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path.join(dir, entry.name), out);
    } else {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const findings = [];
for (const file of walk(ROOT)) {
  if (file === SELF) continue;
  const relative = path.relative(ROOT, file).split(path.sep).join("/");
  if (ALLOW_FILE.test(relative) || SKIP_EXT.test(relative)) continue;
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    continue; // binary/unreadable
  }
  for (const [label, pattern] of PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(text)) !== null) {
      // A value that is public by design is not a finding, wherever it appears.
      if (ALLOWED_VALUES.has(match[0])) continue;
      const line = text.slice(0, match.index).split("\n").length;
      findings.push(`${relative}:${line}: ${label}`);
    }
  }
}

if (findings.length > 0) {
  console.error(`Secret scan failed (${findings.length} finding(s)):`);
  for (const finding of findings) console.error(`  - ${finding}`);
  process.exit(1);
}

console.log("Secret scan passed: no high-confidence credential patterns found.");
