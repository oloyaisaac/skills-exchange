#!/usr/bin/env node
/**
 * REM-027: the client and server dispute vocabularies must stay reconcilable.
 *
 * Found by accident while adding the `fileDispute` callable, and it is the kind of divergence that
 * only becomes visible when a path is wired up:
 *
 *   server (disputeWorkflow.DISPUTE_CATEGORIES): non_completion, partial_completion, quality,
 *           no_show, damage, overcharge, safety, fraud          -- lowercase snake_case
 *   client (DisputeReason enum)                : QUALITY_ISSUE, NO_SHOW, INCOMPLETE_WORK,
 *           OVERCHARGING, MISREPRESENTATION, SAFETY_CONCERN, OTHER -- SCREAMING_SNAKE
 *
 * Nothing compared them for as long as the client wrote its own string straight into Firestore. The
 * moment filing moved through a callable that validates the category, every client reason would have
 * been refused -- with a message about categories that tells the person filing nothing useful.
 *
 * The check is about RECONCILABILITY, not equality. The two vocabularies may differ (they do, and the
 * client's is the more human one), but every value the client can produce must map to a value the
 * server accepts, and every server value must be reachable. A mapping that quietly dropped a category
 * would leave disputes arbitrators cannot classify.
 */
import * as fs from "node:fs";
import path from "node:path";

/** Read `DISPUTE_CATEGORIES` from the policy core. */
export function serverCategories(source) {
  const m = source.match(/DISPUTE_CATEGORIES\s*=\s*\[([\s\S]*?)\]/);
  if (!m) return null;
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

/** Read the client enum values: `NAME("value")`. */
export function clientReasons(source) {
  const m = source.match(/enum class DisputeReason\(val value: String\)\s*\{([\s\S]*?)\n\s*\}/);
  if (!m) return null;
  return [...m[1].matchAll(/\w+\(\s*"([^"]+)"\s*\)/g)].map((x) => x[1]);
}

/** Read `toServer`'s mapping arms: `"CLIENT" -> SERVER_CONST` with the const resolved from the object. */
export function clientMapping(source) {
  const consts = {};
  for (const m of source.matchAll(/const val (\w+)\s*=\s*"([^"]+)"/g)) consts[m[1]] = m[2];
  const fn = source.match(/fun toServer\([\s\S]*?\)\s*:\s*String\s*=\s*when[\s\S]*?\{([\s\S]*?)\n\s{4}\}/);
  if (!fn) return null;
  const arms = {};
  for (const m of fn[1].matchAll(/"([^"]+)"\s*->\s*(?:\w+\.)?(\w+)/g)) {
    const target = consts[m[2]] ?? m[2];
    if (m[1] !== "else") arms[m[1]] = target;
  }
  return arms;
}

export function selftest() {
  const problems = [];
  const server = serverCategories('export const DISPUTE_CATEGORIES = [\n  "alpha",\n  "beta",\n] as const;');
  if (JSON.stringify(server) !== JSON.stringify(["alpha", "beta"])) problems.push("server parse");

  const client = clientReasons('enum class DisputeReason(val value: String) {\n    A("A_ONE"),\n    B("B_ONE");\n}');
  if (JSON.stringify(client) !== JSON.stringify(["A_ONE", "B_ONE"])) problems.push("client parse");

  const map = clientMapping('object X {\n    const val ALPHA = "alpha"\n    fun toServer(clientReason: String): String = when (clientReason) {\n        "A_ONE" -> ALPHA\n        else -> ALPHA\n    }\n}');
  if (!map || map.A_ONE !== "alpha") problems.push("mapping parse");

  if (problems.length) return problems;
  return [];
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const own = selftest();
  if (own.length) {
    console.error("check_dispute_vocabularies selftest: FAILED");
    for (const p of own) console.error(`  - ${p}`);
    process.exit(1);
  }
  if (process.argv.includes("--selftest")) {
    console.log("check_dispute_vocabularies selftest: OK");
    process.exit(0);
  }

  const root = process.cwd();
  const serverFile = path.join(root, "functions/src/disputeWorkflow.ts");
  const clientFile = path.join(root, "app/src/main/java/com/example/data/db/Entities.kt");
  const mapFile = path.join(root, "app/src/main/java/com/example/util/DisputeCategories.kt");
  for (const f of [serverFile, clientFile, mapFile]) {
    if (!fs.existsSync(f)) {
      console.error(`check_dispute_vocabularies: ${path.relative(root, f)} is missing — the guard is stale`);
      process.exit(1);
    }
  }

  const server = serverCategories(fs.readFileSync(serverFile, "utf8"));
  const client = clientReasons(fs.readFileSync(clientFile, "utf8"));
  const mapping = clientMapping(fs.readFileSync(mapFile, "utf8"));
  const declared = [...fs.readFileSync(mapFile, "utf8").matchAll(/val SERVER_CATEGORIES[\s\S]*?setOf\(([\s\S]*?)\)/g)]
    .flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));

  const problems = [];
  if (!server || server.length === 0) problems.push("could not read DISPUTE_CATEGORIES from disputeWorkflow.ts");
  if (!client || client.length === 0) problems.push("could not read the DisputeReason enum from Entities.kt");
  if (!mapping) problems.push("could not read DisputeCategories.toServer");

  if (server && mapping) {
    for (const reason of client ?? []) {
      const mapped = mapping[reason];
      if (!mapped) {
        problems.push(
          `${reason} has no mapping in DisputeCategories.toServer. Every client reason must reach a ` +
            `server category: an unmapped one is silently refused at filing, and the person sees a ` +
            `message about categories instead of about their dispute.`
        );
      } else if (!server.includes(mapped)) {
        problems.push(`${reason} maps to "${mapped}", which DISPUTE_CATEGORIES does not contain`);
      }
    }
    const reachable = new Set(Object.values(mapping));
    // Categories the client cannot express are allowed ONLY when declared, so the gap is a recorded
    // decision. Silently unreachable is still a failure.
    const declaredUnreachable = new Set(
      [...fs.readFileSync(mapFile, "utf8").matchAll(/val CLIENT_UNREACHABLE[\s\S]*?setOf\(([\s\S]*?)\)/g)]
        .flatMap((m) => [...m[1].matchAll(/(?:const val )?(\w+)/g)].map((x) => x[1]))
    );
    const consts = {};
    for (const m of fs.readFileSync(mapFile, "utf8").matchAll(/const val (\w+)\s*=\s*"([^"]+)"/g)) consts[m[1]] = m[2];
    const unreachableOk = new Set([...declaredUnreachable].map((n) => consts[n] ?? n));
    for (const category of server) {
      if (!reachable.has(category) && unreachableOk.has(category)) continue;
      if (!reachable.has(category)) {
        problems.push(
          `server category "${category}" is unreachable from any client reason. An arbitrator cannot ` +
            `be given a category the client can never file.`
        );
      }
    }
  }
  if (server && declared.length) {
    const missing = server.filter((c) => !declared.includes(c));
    if (missing.length) problems.push(`SERVER_CATEGORIES omits ${missing.join(", ")} that the server accepts`);
  }

  if (problems.length) {
    console.error(`check_dispute_vocabularies: FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `check_dispute_vocabularies: OK (${client?.length} client reasons all map into ${server?.length} server categories, all reachable)`
  );
}
