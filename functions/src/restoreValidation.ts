/**
 * Requirement 43: deciding whether a restore actually produced a working database.
 *
 * THE PROBLEM THIS EXISTS FOR. "The import finished without errors" is not evidence that the data is
 * usable. A Firestore export that completed can still restore into a database that is missing half a
 * collection because it was excluded from the export, that has payments marked PAID for jobs that never
 * existed, that has documents pointing at users who were deleted before the snapshot, or that has the
 * rules deployed but the indexes not, so every list query fails. An operator who sees a green import
 * button and stops there has restored a database, not a platform.
 *
 * So this module is the checklist made executable. It takes a `RestoreEvidence` describing what was
 * observed in the ISOLATED target, compares it against the `RestoreExpectation` derived from the export
 * manifest, and returns a verdict an operator can act on. It never reads production, and it never writes
 * anything: its whole job is to refuse to say "restored" when the evidence does not support it.
 *
 * WHAT IT DELIBERATELY DOES NOT DO. It does not decide whether the restore is AUTHORISED to replace
 * production. That is a human decision made against a written procedure (`docs/ops/DEPLOY_AND_ROLLBACK.md`
 * §4a), and a function that returned "safe to promote" would be exactly the kind of automation that ends up
 * restoring over live traffic at 3am. The verdict is about whether the scratch copy is COMPLETE AND
 * CONSISTENT, and every result carries that distinction in its own words.
 */

/** Collections whose absence makes a restore useless even if everything else arrived. */
export const CRITICAL_COLLECTIONS = [
  "users", // every foreign key points here
  "jobs", // the marketplace itself
  "wallets", // money
  "worker_kyc", // identity decisions; losing these makes verified workers unverified
  "admin_audit", // accountability; a restore that loses it loses the record of who did what
] as const;

/**
 * A collection that may legitimately be empty in a fresh environment, so its emptiness is not evidence of
 * a failed restore.
 *
 * Kept explicit rather than assuming "all empty collections are fine": the distinction between "expected
 * to be empty because the feature is new" and "empty because the export missed it" is exactly the
 * judgement an operator needs help with, not the one they should have to make from memory.
 */
export const MAY_BE_EMPTY = [
  "announcement_idempotency",
  "maintenance_windows",
  "sos_dispatch",
  "callable_rate_limits",
] as const;

export interface RestoreExpectation {
  /** Collection name -> document count in the export manifest. */
  exportedCounts: Record<string, number>;
  /** Document ids sampled from the export, per collection. The restore must contain every one. */
  sampledIds?: Record<string, string[]>;
  /** The export's own timestamp, so staleness is a number rather than an impression. */
  exportedAt: number;
}

export interface RestoreEvidence {
  /** Collection name -> document count observed in the TARGET (never production). */
  restoredCounts: Record<string, number>;
  /** Document ids confirmed present in the target, per collection. */
  restoredIds?: Record<string, string[]>;
  /** Collections the target has that the export did not. Usually empty; a non-empty list is a red flag. */
  unexpectedCollections?: string[];
  /** Integrity findings produced by the referential checks, in the operator's own words. */
  integrity?: {
    /** Payment records that name a job not present in the restored `jobs` collection. */
    paymentsWithoutJob?: number;
    /** `worker_kyc` documents naming a user not present in `users`. */
    kycWithoutUser?: number;
    /** Jobs whose owner does not exist in `users`. */
    jobsWithoutOwner?: number;
    /** Audit rows whose actor does not exist (may be legitimate for deleted accounts; reported, not failed). */
    auditWithoutActor?: number;
  };
  /** Indexes the queries need, and whether the target has them built. */
  indexes?: { required: number; built: number };
  /** Whether a rules deployment is present and its version matches the one in the repository. */
  rules?: { deployed: boolean; matchesRepository: boolean };
  /** Time the restore took, in milliseconds, for the recovery-time record. */
  restoreDurationMs?: number;
  now: number;
}

export type RestoreSeverity = "BLOCKING" | "WARNING" | "INFO";

export interface RestoreFinding {
  severity: RestoreSeverity;
  code: string;
  /** What is wrong, in words an operator can act on. */
  detail: string;
}

export type RestoreVerdict =
  | { ok: true; verdict: "COMPLETE_AND_CONSISTENT"; findings: RestoreFinding[]; summary: string }
  | { ok: false; verdict: "INCOMPLETE_OR_INCONSISTENT"; findings: RestoreFinding[]; summary: string };

/** The export is stale enough that restoring it would silently discard recent writes. */
export const STALE_EXPORT_MS = 26 * 60 * 60 * 1000;

/** A restored count may differ from the export by this fraction before it is a finding. */
const COUNT_TOLERANCE = 0.02;

export function assessRestore(
  expectation: RestoreExpectation,
  evidence: RestoreEvidence
): RestoreVerdict {
  const findings: RestoreFinding[] = [];

  // --- 1. Did every exported collection arrive? --------------------------------------------------
  for (const [collection, expected] of Object.entries(expectation.exportedCounts)) {
    const actual = evidence.restoredCounts[collection];
    if (actual === undefined) {
      findings.push({
        severity: isCritical(collection) ? "BLOCKING" : "WARNING",
        code: "COLLECTION_MISSING",
        detail: `${collection} is in the export (${expected} documents) but is absent from the target`,
      });
      continue;
    }
    if (expected === 0) {
      if (actual !== 0) {
        // More documents than the export had is not a "better" restore: it means the target was not
        // empty before the restore, so the counts no longer prove anything.
        findings.push({
          severity: "WARNING",
          code: "MORE_THAN_EXPORTED",
          detail: `${collection} had 0 documents in the export but ${actual} in the target; the target was not empty`,
        });
      }
      continue;
    }
    if (actual < expected) {
      const missing = expected - actual;
      const lostFraction = missing / expected;
      findings.push({
        // A missing collection is worse than a short one, and a 2% shortfall on `users` is worse than on
        // `reviews`: both distinctions decide whether the operator keeps going.
        severity: lostFraction > COUNT_TOLERANCE || isCritical(collection) ? "BLOCKING" : "WARNING",
        code: "COUNT_SHORTFALL",
        detail: `${collection}: export has ${expected}, target has ${actual} (${missing} missing, ${
          (lostFraction * 100).toFixed(1)
        }%)`,
      });
    }
    // A target having MORE than the export is normal when the target was used after the import; it is
    // reported because it makes every other count harder to interpret, not because it is a failure.
    if (actual > expected) {
      findings.push({
        severity: "INFO",
        code: "COUNT_EXCEEDS_EXPORT",
        detail: `${collection}: target has ${actual}, export has ${expected}. If the target was written to ` +
          "after the import, the counts no longer prove completeness",
      });
    }
  }

  // --- 2. Critical collections must exist even if the manifest forgot them ------------------------
  for (const collection of CRITICAL_COLLECTIONS) {
    const present = evidence.restoredCounts[collection];
    if (present === undefined && expectation.exportedCounts[collection] === undefined) {
      // Neither the export nor the target has it. On a real platform this means the restore is of the
      // wrong project or the wrong export.
      findings.push({
        severity: "BLOCKING",
        code: "CRITICAL_COLLECTION_ABSENT",
        detail:
          `${collection} is absent from both the export manifest and the target. A restore of this ` +
          "platform always contains it, so this is probably the wrong export or the wrong project",
      });
    }
  }

  // --- 3. Sampled ids: the only direct proof a specific document came back ------------------------
  for (const [collection, ids] of Object.entries(expectation.sampledIds ?? {})) {
    const restored = new Set(evidence.restoredIds?.[collection] ?? []);
    const missing = ids.filter((id) => !restored.has(id));
    if (missing.length > 0) {
      findings.push({
        severity: "BLOCKING",
        code: "SAMPLED_DOCUMENT_MISSING",
        detail: `${collection}: ${missing.length} of ${ids.length} sampled documents did not restore ` +
          `(first missing: ${missing[0]})`,
      });
    }
  }

  // --- 4. Referential integrity: counts can be right while relationships are broken ---------------
  const integrity = evidence.integrity ?? {};
  if ((integrity.paymentsWithoutJob ?? 0) > 0) {
    findings.push({
      severity: "BLOCKING",
      code: "ORPHANED_PAYMENTS",
      detail:
        `${integrity.paymentsWithoutJob} payment record(s) name a job that is not in the restored jobs ` +
        "collection. A payment whose job is gone cannot be reconciled, refunded or disputed",
    });
  }
  if ((integrity.jobsWithoutOwner ?? 0) > 0) {
    findings.push({
      severity: "BLOCKING",
      code: "ORPHANED_JOBS",
      detail: `${integrity.jobsWithoutOwner} job(s) have no owner account in the restore; nobody can act on them`,
    });
  }
  if ((integrity.kycWithoutUser ?? 0) > 0) {
    findings.push({
      severity: "WARNING",
      code: "ORPHANED_KYC",
      detail:
        `${integrity.kycWithoutUser} identity record(s) name a user who is not present. Legitimate for an ` +
        "erased account (the KYC record deliberately outlives the profile), so this is reported, not failed",
    });
  }
  if ((integrity.auditWithoutActor ?? 0) > 0) {
    findings.push({
      severity: "INFO",
      code: "AUDIT_ACTOR_ABSENT",
      detail:
        `${integrity.auditWithoutActor} audit row(s) name an actor with no account. Expected for deleted ` +
        "accounts and retained deliberately: an audit trail must survive its subject",
    });
  }

  // --- 5. The queries must work, not just the documents -----------------------------------------
  if (evidence.indexes !== undefined && evidence.indexes.built < evidence.indexes.required) {
    findings.push({
      severity: "BLOCKING",
      code: "INDEXES_NOT_BUILT",
      detail:
        `${evidence.indexes.built} of ${evidence.indexes.required} required indexes are built. Every list ` +
        "query backed by a missing composite fails, so the app reads as empty even though the data is there",
    });
  }
  if (evidence.rules !== undefined) {
    if (!evidence.rules.deployed) {
      findings.push({
        severity: "BLOCKING",
        code: "RULES_NOT_DEPLOYED",
        detail: "No security rules are deployed against the target; the data is there but unprotected",
      });
    } else if (!evidence.rules.matchesRepository) {
      // Not blocking: an older ruleset can be functionally correct, and blocking here would stop an
      // operator from validating a restore into a project running last week's rules.
      findings.push({
        severity: "WARNING",
        code: "RULES_DIVERGED",
        detail: "The deployed rules differ from the repository's firestore.rules; the restore may behave differently",
      });
    }
  }

  // --- 6. Unexpected collections: usually the wrong target --------------------------------------
  const unexpected = evidence.unexpectedCollections ?? [];
  if (unexpected.length > 0) {
    findings.push({
      severity: "WARNING",
      code: "UNEXPECTED_COLLECTIONS",
      detail:
        `${unexpected.length} collection(s) exist in the target but not in the export (${unexpected
          .slice(0, 5)
          .join(", ")}). If this is a fresh scratch project, something wrote to it before validation`,
    });
  }

  // --- 7. Staleness: a perfect restore of an old export is still a data-loss event --------------
  const age = evidence.now - expectation.exportedAt;
  if (age > STALE_EXPORT_MS) {
    findings.push({
      severity: "WARNING",
      code: "EXPORT_STALE",
      detail:
        `The export is ${Math.round(age / 3_600_000)} hours old. Restoring it discards every write since, ` +
        "including wallet and escrow movements; reconcile those before use",
    });
  }

  const blocking = findings.filter((finding) => finding.severity === "BLOCKING");
  const warnings = findings.filter((finding) => finding.severity === "WARNING");
  const ok = blocking.length === 0;

  const summary = ok
    ? `Restore validated: no blocking findings` +
      (warnings.length > 0 ? `, ${warnings.length} warning(s) to read before use` : "") +
      ". This says the SCRATCH copy is complete and consistent. It does not authorise promoting it over " +
      "production, which is a separate written decision (DEPLOY_AND_ROLLBACK.md 4a)."
    : `Restore NOT validated: ${blocking.length} blocking finding(s). Do not promote this restore. In most ` +
      "cases the fix is to re-run the import into a fresh scratch project rather than to repair documents.";

  return ok
    ? { ok: true, verdict: "COMPLETE_AND_CONSISTENT", findings, summary }
    : { ok: false, verdict: "INCOMPLETE_OR_INCONSISTENT", findings, summary };
}

function isCritical(collection: string): boolean {
  return (CRITICAL_COLLECTIONS as readonly string[]).includes(collection);
}

/**
 * Whether the target may receive a restore at all.
 *
 * Guarded separately from `assessRestore` because this is the check that prevents the one irreversible
 * mistake: importing over live data. The repository's procedure says restore into an isolated project
 * only, and a procedure that lives in a document is skipped under pressure -- so a runnable check that
 * refuses an environment whose name looks like production is worth having even though the operator can
 * still override it by hand.
 */
export function restoreTargetIsSafe(targetProjectId: string): { ok: true } | { ok: false; reason: string } {
  const id = targetProjectId.trim().toLowerCase();
  if (id.length === 0) {
    return { ok: false, reason: "No target project given. Refusing rather than defaulting to production." };
  }
  // Deliberately pessimistic: a name that merely CONTAINS "prod" is treated as production, because the
  // cost of a false positive is a confused operator, and the cost of a false negative is live data
  // overwritten with a day-old copy.
  const looksLikeProduction = /(^|[-_])prod(uction)?($|[-_])|^skills-exchange-f9189$|^skills-exchange$/.test(id);
  if (looksLikeProduction) {
    return {
      ok: false,
      reason:
        `"${targetProjectId}" looks like a production project. A restore over production reintroduces ` +
        "every write since the export, including wallet balances. Restore into a scratch project instead.",
    };
  }
  if (!/(scratch|staging|restore|drill|sandbox|test)/.test(id)) {
    // Not a hard refusal: there are legitimate names that do not contain these words. But a target the
    // operator has to think about is a target they have thought about.
    return {
      ok: false,
      reason:
        `"${targetProjectId}" does not contain scratch, staging, restore, drill, sandbox or test. If it is ` +
        "genuinely an isolated project, name it so in the procedure; otherwise this is the wrong target.",
    };
  }
  return { ok: true };
}
