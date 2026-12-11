#!/usr/bin/env node
/**
 * `docs/TRUST_SAFETY_GAP_MATRIX.md` classifies twelve backend modules as WIRED or UNWIRED. That claim is
 * checkable, and it drifted: when this guard was written, the matrix still said nine of the twelve were
 * "IMPLEMENTED, UNWIRED" while `index.ts` imported and called six of them. A reader deciding what work
 * remained would have started on modules that were already in production paths.
 *
 * The rule is deliberately narrow, because a wrong verdict here is worse than no verdict:
 *
 *   - A module the matrix calls **UNWIRED** must not be imported by `functions/src/index.ts`.
 *   - A module the matrix calls **WIRED** must be imported there.
 *
 * "Imported" is the honest proxy for "reachable from a callable". It does not prove the import is CALLED,
 * and the matrix rows carry the note naming the call site for that reason. This guard catches the failure
 * that actually happened -- a whole module appearing or disappearing from the callable path while the
 * document kept describing the other state -- and nothing more.
 *
 * Modules the matrix lists but that live outside `index.ts` (a helper reached through another module) are
 * declared in `INDIRECT` with the path that reaches them, so the guard does not demand a direct import
 * that would be architecturally wrong.
 */

import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MATRIX = "docs/TRUST_SAFETY_GAP_MATRIX.md";
const INDEX = "functions/src/index.ts";

/**
 * Modules whose reachability is through another module rather than directly from `index.ts`.
 * Key: the module basename without extension. Value: why a direct import is not expected.
 */
const INDIRECT = {};

const problems = [];

function read(rel) {
  const path = join(root, rel);
  if (!existsSync(path)) {
    problems.push(`${rel} is missing`);
    return null;
  }
  return readFileSync(path, "utf8");
}

const matrix = read(MATRIX);
const index = read(INDEX);

if (matrix !== null && index !== null) {
  // Rows look like: | 6 | Location privacy and ... | **WIRED** (...) | `functions/src/locationPrivacy.ts` | 26 |
  // `PARTLY WIRED` exists because a binary verdict was hiding a real state. Row 2 said "WIRED" for
  // the administrative role matrix while 2 of its 21 capabilities were enforced at a call site and 15
  // admin callables still authorised on the flat claim. The honest reading -- "imported and used, but
  // not completely" -- had no way to be written down, so the matrix said something better than the
  // truth and the guard had nothing to catch. A verdict the guard understands is a verdict that can
  // be checked.
  const rowRe = /^\|\s*\d+\s*\|[^|]*\|\s*\*\*(WIRED|PARTLY WIRED|IMPLEMENTED, UNWIRED)\*\*[^|]*\|\s*`functions\/src\/([A-Za-z0-9_]+)\.ts`/gm;
  let seen = 0;
  let match;
  while ((match = rowRe.exec(matrix)) !== null) {
    seen += 1;
    const [, verdict, moduleName] = match;
    if (Object.prototype.hasOwnProperty.call(INDIRECT, moduleName)) continue;

    const imported = new RegExp(`from \`?"\\./${moduleName}(\\.js)?"\`?`).test(index);
    // PARTLY WIRED means exactly "imported, but not every path through it is enforced" — so it must
    // be imported, like WIRED, and the matrix must say how much remains. A partial claim with no
    // stated remainder is how "partly" decays into "wired" in a reader's memory.
    const saysWired = verdict === "WIRED" || verdict === "PARTLY WIRED";
    if (verdict === "PARTLY WIRED" && !/measured|remaining|still authorise/i.test(matrix)) {
      problems.push(
        `${moduleName}: the matrix calls it PARTLY WIRED but states no measured remainder. A partial ` +
          `verdict without a number is indistinguishable from a completed one.`
      );
    }

    if (saysWired && !imported) {
      problems.push(
        `${moduleName}: the matrix says WIRED but \`${INDEX}\` never imports it. Either the wiring was ` +
          `reverted (and the matrix is now the false claim a reader would trust) or it belongs in ` +
          `INDIRECT with the path that reaches it.`
      );
    }
    if (!saysWired && imported) {
      problems.push(
        `${moduleName}: the matrix says "IMPLEMENTED, UNWIRED" but \`${INDEX}\` imports it. A reader ` +
          `deciding what work remains would start on a module already on a live path. Update the row.`
      );
    }
  }

  if (seen === 0) {
    // The row regex matched nothing, which means the table was reformatted. Reporting zero checked rows
    // as success is the "at most one X when X is zero" defect this repository has hit before.
    problems.push(
      `${MATRIX}: no capability rows matched. The table format changed, so this guard checked nothing; ` +
        `update the regex rather than accepting a vacuous pass.`
    );
  } else if (seen < 12) {
    problems.push(`${MATRIX}: only ${seen} of the twelve rows matched; the table is incomplete or reformatted.`);
  }

  if (problems.length === 0) {
    console.log(
      `check_trust_matrix_wiring: OK (${seen} capability rows; every WIRED module is imported by index.ts ` +
        `and every UNWIRED one is not)`
    );
    process.exit(0);
  }
}

console.log(`check_trust_matrix_wiring: FAILED (${problems.length})`);
for (const problem of problems) console.log(`  - ${problem}`);
process.exit(1);
