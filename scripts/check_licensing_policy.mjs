#!/usr/bin/env node
/**
 * GAP-010: the regulated-trade list exists in three places, and they must agree.
 *
 * ## Why there are three copies at all
 *
 *   - `firestore.rules` needs the list to REFUSE a quote. A rule cannot import TypeScript, and it
 *     cannot call a function.
 *   - `functions/src/tradeLicensing.ts` needs it to decide and to EXPLAIN, and it carries the reason
 *     each trade is on the list.
 *   - the client needs it to disable the quote button with a sentence BEFORE the worker fills in a
 *     form the server will reject.
 *
 * A single source would be better and is not available without moving quote creation behind a
 * callable -- which is the right long-term shape (and the same conclusion GAP-009's note reaches) but
 * is a larger change than this feature. So the duplication stays, and this guard is what makes it
 * safe: three copies that cannot drift are one policy with three renderings.
 *
 * ## What it asserts
 *
 *  1. The three lists are the SAME SET. A trade added to the rule but not to the callable would be
 *     refused without explanation; one added to the callable but not the rule would be explained and
 *     not enforced.
 *  2. Every regulated trade still states WHY. An entry with no stated reason is a policy nobody can
 *     review, which is how a licensing list becomes a list of jobs somebody disliked.
 *  3. No client can write a licence record. That is the whole gate: if a worker could approve
 *     themselves, the list would not matter.
 *
 * Usage: node scripts/check_licensing_policy.mjs [--selftest]
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = "firestore.rules";
const SERVER = "functions/src/tradeLicensing.ts";
const CLIENT = "app/src/main/java/com/example/data/remote/TradeLicensing.kt";

/** Trades from the rules helper's `trade in [...]` list. */
export function ruleTrades(source) {
  const m = /function requiresLicence\(trade\) \{\s*return trade in \[([^\]]*)\]/.exec(source);
  if (!m) return null;
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
}

/** Trades from the server's `REGULATED_TRADES` object literal. */
export function serverTrades(source) {
  const at = source.indexOf("export const REGULATED_TRADES");
  if (at === -1) return null;
  const open = source.indexOf("{", at);
  const close = source.indexOf("});", open);
  if (open === -1 || close === -1) return null;
  const block = source.slice(open, close);
  return [...block.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*):\s*"/gm)].map((m) => m[1]).sort();
}

/** Trades from the client's `REGULATED_TRADES` set. */
export function clientTrades(source) {
  const m = /val REGULATED_TRADES[^=]*=\s*setOf\(([\s\S]*?)\)/.exec(source);
  if (!m) return null;
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort();
}

/** Every regulated trade must still carry a reason of its own. */
export function tradesWithoutReason(source) {
  const at = source.indexOf("export const REGULATED_TRADES");
  if (at === -1) return ["server: no REGULATED_TRADES"];
  const open = source.indexOf("{", at);
  const close = source.indexOf("});", open);
  const block = source.slice(open, close);
  const missing = [];
  for (const m of block.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*):\s*"([^"]*)",?/gm)) {
    // A "reason" of a few words is a placeholder, not a reason. 30 characters is the floor the
    // server's own test uses, so the two agree on what counts.
    if (m[2].trim().length < 30) missing.push(m[1]);
  }
  return missing;
}

/** The `trade_licences` rule must refuse every client write. */
export function licenceWritableByClient(rules) {
  const at = rules.indexOf("match /trade_licences/{licenceId}");
  if (at === -1) return { found: false };
  const end = rules.indexOf("match /", at + 10);
  const block = rules.slice(at, end === -1 ? undefined : end);
  return { found: true, writable: /allow\s+write:\s*if\s+true/.test(block) };
}

export function check({ rules, server, client }) {
  const problems = [];

  const r = ruleTrades(rules);
  const s = serverTrades(server);
  const c = clientTrades(client);

  if (r === null) problems.push("firestore.rules: could not read the `trade in [...]` list");
  if (s === null) problems.push("tradeLicensing.ts: could not read REGULATED_TRADES");
  if (c === null) problems.push("TradeLicensing.kt: could not read REGULATED_TRADES");

  if (r && s) {
    for (const t of s) if (!r.includes(t)) problems.push(`${t} is regulated on the server but the rules allow a quote`);
    for (const t of r) if (!s.includes(t)) problems.push(`${t} is refused by the rules but the server does not know it`);
  }
  if (s && c) {
    for (const t of s) if (!c.includes(t)) problems.push(`${t} is regulated on the server but the client does not say so`);
    for (const t of c) if (!s.includes(t)) problems.push(`${t} is named on the client but is not regulated on the server`);
  }

  for (const t of tradesWithoutReason(server)) {
    problems.push(`${t} is a regulated trade with no substantive reason -- a policy nobody can review`);
  }

  const w = licenceWritableByClient(rules);
  if (!w.found) {
    problems.push("firestore.rules has no `trade_licences` rule -- the gate reads a collection nobody declared");
  } else if (w.writable) {
    problems.push(
      "`trade_licences` is client-writable: a worker could approve their own licence and quote anything"
    );
  }

  return problems;
}

function main() {
  const selftest = process.argv.includes("--selftest");
  const rules = readFileSync(join(ROOT, RULES), "utf8");
  const server = readFileSync(join(ROOT, SERVER), "utf8");
  const client = readFileSync(join(ROOT, CLIENT), "utf8");

  if (selftest) {
    const failures = [];
    if (check({ rules, server, client }).length > 0) failures.push("selftest: the faithful fixture did not pass");

    // 1. A trade dropped from the rules must be reported.
    const narrowed = rules.replace(
      "'Electrical', 'Plumbing', 'Fumigation', 'AutoElectrical', 'Fitness'",
      "'Electrical', 'Plumbing', 'Fumigation', 'AutoElectrical'"
    );
    if (narrowed === rules) failures.push("selftest: could not narrow the rules list");
    else if (check({ rules: narrowed, server, client }).length === 0)
      failures.push("selftest: a trade the rules stopped refusing was NOT reported");

    // 2. A trade the client does not name must be reported.
    const clientShort = client.replace('"Fitness"', '"Fit"');
    if (clientShort === client) failures.push("selftest: could not edit the client list");
    else if (check({ rules, server, client: clientShort }).length === 0)
      failures.push("selftest: a trade the client does not name was NOT reported");

    // 3. A reason reduced to a placeholder must be reported.
    const thin = server.replace(
      "Installations on a live supply injure the occupant and the next tenant.",
      "it is bad"
    );
    if (thin === server) failures.push("selftest: could not thin a reason");
    else if (check({ rules, server: thin, client }).length === 0)
      failures.push("selftest: a placeholder reason was NOT reported");

    // 4. THE ONE THAT MATTERS: a client-writable licence record.
    const writable = rules.replace(
      "match /trade_licences/{licenceId} {\n      allow read: if isAuthenticated() && (",
      "match /trade_licences/{licenceId} {\n      allow write: if true;\n      allow read: if isAuthenticated() && ("
    );
    if (writable === rules) failures.push("selftest: could not make the licence rule writable");
    else if (check({ rules: writable, server, client }).length === 0)
      failures.push("selftest: a client-writable licence record was NOT reported");

    if (failures.length > 0) {
      console.error("check_licensing_policy: SELFTEST FAILED");
      for (const f of failures) console.error(`  - ${f}`);
      process.exit(1);
    }
    console.log(
      "check_licensing_policy --selftest: OK (faithful fixture passes; a narrowed rule list, a short " +
        "client list, a placeholder reason and a client-writable licence are each refused)"
    );
    return;
  }

  const problems = check({ rules, server, client });
  if (problems.length > 0) {
    console.error("check_licensing_policy: FAILED");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  const trades = ruleTrades(rules) ?? [];
  console.log(
    `check_licensing_policy: OK (${trades.length} regulated trade(s) agree across the rules, the ` +
      `server and the client; every one states its reason; no client may write a licence record)`
  );
}

main();
