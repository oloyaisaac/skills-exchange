#!/usr/bin/env node
/**
 * The per-app language picker and the locale folders must agree, in both directions.
 *
 * THREE FAILURES THIS CATCHES, all silent without it:
 *
 *   1. A locale in `locales_config.xml` with no `values-<tag>` folder. The picker offers a language that
 *      falls back to English, and the person who chose it concludes the app is broken rather than
 *      untranslated. This is worse than not offering the language at all.
 *   2. A complete `values-<tag>` folder missing from the config. The translation exists and no user can
 *      reach it -- which is exactly the state this repository was in until `locales_config.xml` was added:
 *      `values-sw` shipped and the Android 13 picker offered only "System default".
 *   3. The default locale (`en`) missing from the config. A user who switches to another language then has
 *      no in-app way back.
 *
 * Run: node scripts/check_locale_config.mjs
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const RES = "app/src/main/res";
const CONFIG = join(RES, "xml/locales_config.xml");

/** `values-sw` -> `sw`; `values-b+sr+Latn` -> null (a BCP-47 folder this check does not model). */
function tagOf(folder) {
  const match = /^values-([a-z]{2,3})$/.exec(folder);
  return match ? match[1] : null;
}

export function checkLocaleConfig(res = RES) {
  const problems = [];
  const config = join(res, "xml/locales_config.xml");

  if (!existsSync(config)) {
    // The manifest points at @xml/locales_config, so its absence is a build break, not a style issue.
    return [
      `${config} is missing, but AndroidManifest.xml declares android:localeConfig="@xml/locales_config"`,
    ];
  }

  const declared = [...readFileSync(config, "utf8").matchAll(/<locale\s+android:name="([a-z]{2,3})"/g)].map(
    (m) => m[1]
  );
  if (declared.length === 0) problems.push(`${config} declares no <locale> at all`);

  const declaredSet = new Set(declared);
  const folders = readdirSync(res)
    .filter((entry) => entry.startsWith("values-"))
    .map(tagOf)
    .filter((tag) => tag !== null);
  const folderSet = new Set(folders);

  for (const tag of declaredSet) {
    // The default locale lives in `values/`, not `values-en/`. Android treats a bare `values-<default>`
    // folder as redundant, and the app does not have one -- so "en" is satisfied by `values/` itself.
    // Without this exception the check would refuse the CORRECT configuration, which is the quickest way
    // to get a guard switched off.
    if (tag === "en") continue;
    if (!folderSet.has(tag)) {
      problems.push(
        `${config} offers "${tag}" but there is no values-${tag}/strings.xml -- the picker would show a ` +
          "language that silently reads as English"
      );
    }
  }
  for (const tag of folderSet) {
    if (!declaredSet.has(tag)) {
      problems.push(
        `values-${tag} exists but ${config} does not list it -- the translation ships and no user can ` +
          "select it from the system language picker"
      );
    }
  }
  if (!declaredSet.has("en")) {
    problems.push(
      `${config} does not list "en": a user who switches to another language has no in-app way back to it`
    );
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = checkLocaleConfig();
  if (problems.length === 0) {
    console.log("check_locale_config: OK (every declared language has a full locale folder, every folder is declared, English is listed)");
    process.exit(0);
  }
  console.error("check_locale_config: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
