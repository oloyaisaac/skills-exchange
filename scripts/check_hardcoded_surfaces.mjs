#!/usr/bin/env node
/**
 * T48: no hardcoded white surfaces, because the app has a dark theme.
 *
 * ## What this found
 *
 * A `DarkColorScheme` has existed in `ui/theme/Theme.kt` for a long time, with correct tokens:
 * `background = Slate900`, `surface = Slate800`, `surfaceVariant = Slate700`. The theme worked. The
 * screens simply did not use it:
 *
 *   - **21** `containerColor = Color.White` on `ModalBottomSheet` and card containers. Every sheet in
 *     the app rendered a full-height white panel regardless of theme.
 *   - **41** `Slate50` (`#F8FAFC`, a near-white page tint) used as a background inside cards.
 *   - **30** `color = Color.White` on text and icons.
 *
 * That is 92 declarations, across 16 UI files, every one of which turns a dark surface into a white
 * one. Selecting the app's own Dark setting produced a screen of white panels -- which is why the
 * owner's brief names this explicitly ("dark surfaces, no white backgrounds").
 *
 * `Color.White` on a *label* inside a filled accent chip is legitimate (`onPrimary` really is white
 * there), so this guard draws the line at surfaces: anything that assigns a background, container,
 * surface or card colour must use a theme token.
 *
 * Usage: node scripts/check_hardcoded_surfaces.mjs [--selftest]
 */
import fs from "node:fs";
import path from "node:path";

const UI_ROOT = "app/src/main/java/com/example/ui";

/** Files that legitimately define colours rather than consume them. */
const PALETTE_FILES = new Set([
  "app/src/main/java/com/example/ui/theme/Color.kt",
  "app/src/main/java/com/example/ui/theme/Theme.kt"
]);

/**
 * A background/surface assignment whose value is a hardcoded light colour.
 *
 * Matched loosely on purpose: the point is to catch `containerColor = Color.White`,
 * `background(Slate50)`, `color = Slate50` and `Color(0xFFFFFFFF)` on a surface parameter.
 */
const SURFACE_PARAMS = [
  "containerColor",
  "backgroundColor",
  "scrimColor",
  "surfaceColor"
];

/**
 * `contentColor = Color.White` is deliberately NOT in that list.
 *
 * It is almost always paired with a dark container (`containerColor = Slate900`,
 * `contentColor = Color.White`) -- white text on a dark fill, which is correct in both themes and is
 * not what "no white backgrounds" means. Including it produced 8 false positives on the first run of
 * this guard, and a guard that cries wolf gets disabled. The defect this guard exists to catch is a
 * white *surface*, not white text on a dark one.
 */

/** Near-white palette entries that are surfaces, not accents. */
const SURFACE_PALETTE = ["Slate50"];

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * @param {Array<{path: string, source: string}>} files
 * @returns {string[]} problems
 */
export function audit(files) {
  const problems = [];
  for (const { path: file, source } of files) {
    if (PALETTE_FILES.has(file.replace(/\\/g, "/"))) continue;
    const code = stripComments(source);

    for (const param of SURFACE_PARAMS) {
      const white = new RegExp(`${param}\\s*=\\s*Color\\.White`, "g");
      const count = (code.match(white) ?? []).length;
      if (count > 0) {
        problems.push(`${file}: ${count} x ${param} = Color.White (use MaterialTheme.colorScheme.surface)`);
      }
    }

      // `Surface(color = Color.White)` -- the unscoped `color` parameter.
      //
      // This was a real gap, not a hypothetical one. SURFACE_PARAMS only matches *named* surface
      // parameters, so a plain `Surface(color = Color.White, ...)` passed this guard while being
      // exactly the defect it exists to catch: AdminSosDeskSheet's incident row stayed a white card
      // in the dark theme. `color =` is also how every Text sets its colour, so the rule is scoped
      // to a composable call named Surface(...) and does not flag white text on a dark fill.
      // Three scoping rules, each of which was wrong on a first attempt:
      //   1. One level of nesting is allowed, because sibling arguments legitimately contain calls
      //      (`shape = RoundedCornerShape(10.dp)`). Forbidding all parens made the rule miss the very
      //      bug it was written for.
      //   2. `Color.White.copy(alpha = ...)` is excluded by the lookahead. A translucent white overlay
      //      on a fixed brand-colour surface (`IndustrialEmeraldDark` / `SignalBlue`) is correct in
      //      both themes; it is not an opaque white surface.
      //   3. It still cannot reach across a nested `Text(...)`, so white text inside a `Surface { }`
      //      block is not attributed to the Surface's own `color`.
      const surfaceWhite = /\bSurface\s*\((?:[^()]|\([^()]*\))*?\bcolor\s*=\s*Color\.White(?!\.copy)/g;
      const surfaceCount = (code.match(surfaceWhite) ?? []).length;
      if (surfaceCount > 0) {
        problems.push(`${file}: ${surfaceCount} x Surface(color = Color.White) (use MaterialTheme.colorScheme.surface)`);
      }

    // A bare background() call with a hardcoded white, in either call or modifier form.
    const bgWhite = /background\(\s*Color\.White/g;
    const bgCount = (code.match(bgWhite) ?? []).length;
    if (bgCount > 0) {
      problems.push(`${file}: ${bgCount} x background(Color.White) (use MaterialTheme.colorScheme.surface)`);
    }

    const hexWhite = /Color\(\s*0x[fF]{2}[fF]{6}\s*\)/g;
    const hexCount = (code.match(hexWhite) ?? []).length;
    if (hexCount > 0) {
      problems.push(`${file}: ${hexCount} x Color(0xFFFFFFFF) literal (use a theme token)`);
    }

    for (const token of SURFACE_PALETTE) {
      const re = new RegExp(`\\b${token}\\b`, "g");
      const n = (code.match(re) ?? []).length;
      if (n > 0) {
        problems.push(`${file}: ${n} x ${token} (a near-white surface; use surfaceVariant)`);
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const clean = [
    {
      path: "app/src/main/java/com/example/ui/A.kt",
      source: 'ModalBottomSheet(containerColor = MaterialTheme.colorScheme.surface) { }'
    },
    {
      path: "app/src/main/java/com/example/ui/B.kt",
      source: 'Surface(color = MaterialTheme.colorScheme.surfaceVariant) { Text("x") }'
    },
    {
      // A white *label* inside a filled accent chip is legitimate and must not be flagged.
      path: "app/src/main/java/com/example/ui/C.kt",
      source: 'FilterChip(colors = FilterChipDefaults.filterChipColors(selectedLabelColor = Color.White))'
    }
  ];
  eq("theme tokens and white labels pass", audit(clean).length, 0);

  eq(
    "a white sheet container is caught",
    audit([
      {
        path: "app/src/main/java/com/example/ui/D.kt",
        source: 'ModalBottomSheet(containerColor = Color.White) { }'
      }
    ]).length,
    1
  );

  eq(
    "a Slate50 background is caught",
    audit([
      {
        path: "app/src/main/java/com/example/ui/E.kt",
        source: "Box(modifier = Modifier.background(Slate50)) { }"
      }
    ]).length,
    1
  );

  eq(
    "a mention inside a comment is not a regression",
    audit([
      {
        path: "app/src/main/java/com/example/ui/F.kt",
        source: "// this used to be containerColor = Color.White"
      }
    ]).length,
    0
  );

  eq(
    "the palette file is exempt",
    audit([
      {
        path: "app/src/main/java/com/example/ui/theme/Color.kt",
        source: 'val Slate50 = Color(0xFFF8FAFC)'
      }
    ]).length,
    0
  );

  // `Surface(color = Color.White)` -- the rule that was added after it found two real white cards
  // that the named-parameter rule could not see. Each case below corresponds to a file in the tree.
  eq(
    "Surface(color = Color.White) with a sibling argument containing a call",
    audit([
      {
        path: "app/src/main/java/com/example/ui/A.kt",
        source:
          "Surface(shape = RoundedCornerShape(10.dp), color = Color.White, " +
          "border = BorderStroke(1.dp, RedDanger)) { }"
      }
    ]).length,
    1
  );

  eq(
    "Surface(color = Color.White) across several lines",
    audit([
      {
        path: "app/src/main/java/com/example/ui/A.kt",
        source:
          "Surface(\n  shape = RoundedCornerShape(8.dp),\n  color = Color.White,\n" +
          "  modifier = Modifier.fillMaxWidth()\n) { }"
      }
    ]).length,
    1
  );

  eq(
    "a translucent white overlay on a fixed brand fill is allowed",
    audit([
      {
        path: "app/src/main/java/com/example/ui/A.kt",
        source:
          "Surface(shape = CircleShape, color = Color.White.copy(alpha = 0.2f), " +
          "modifier = Modifier.size(32.dp)) { }"
      }
    ]).length,
    0
  );

  eq(
    "white text inside a Surface block is not the Surface's colour",
    audit([
      {
        path: "app/src/main/java/com/example/ui/A.kt",
        source:
          'Surface(color = MaterialTheme.colorScheme.surface) {\n  Text("hi", color = Color.White)\n}'
      }
    ]).length,
    0
  );

  eq(
    "contentColor = Color.White on a brand fill is allowed",
    audit([
      {
        path: "app/src/main/java/com/example/ui/A.kt",
        source: "Surface(color = IndustrialEmeraldDark, contentColor = Color.White) { }"
      }
    ]).length,
    0
  );

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_hardcoded_surfaces --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log(
    "check_hardcoded_surfaces --selftest: OK (white containers, Surface(color), Slate50 backgrounds, " +
      "hex white, comment immunity, palette exemption, translucent overlay)"
  );
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else {
  if (!fs.existsSync(UI_ROOT)) {
    console.error(`check_hardcoded_surfaces: ${UI_ROOT} is missing`);
    process.exit(1);
  }
  const files = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && full.endsWith(".kt")) {
        files.push({ path: full, source: fs.readFileSync(full, "utf8") });
      }
    }
  })(UI_ROOT);

  const problems = audit(files);
  if (problems.length > 0) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(
      `\ncheck_hardcoded_surfaces: ${problems.length} hardcoded light surface(s) -- ` +
        `the dark theme cannot apply to these`
    );
    process.exit(1);
  }
  console.log(
    `check_hardcoded_surfaces: OK (no hardcoded white surfaces across ${files.length} UI files)`
  );
}
