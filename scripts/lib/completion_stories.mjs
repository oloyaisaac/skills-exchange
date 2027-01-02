// This mission has a new lifecycle; do not reinterpret legacy story history.
export const COMPLETION_STATUSES = ["NOT_STARTED", "INVESTIGATING", "BLOCKED", "IMPLEMENTING", "TESTING", "COMPLETED", "VERIFIED_EXTERNALLY"];
export function auditCompletionStory(story) {
  const errors = [];
  const fail = message => errors.push(`${story.id}: ${message}`);
  if (!COMPLETION_STATUSES.includes(story.status)) fail("invalid completion lifecycle status");
  for (const field of ["problem", "root_cause", "verification_note"]) {
    if (typeof story[field] !== "string" || !story[field].trim()) fail(`missing ${field}`);
  }
  for (const field of ["files_likely_affected", "acceptance_criteria", "implementation", "unit_tests", "integration_tests", "security_tests", "test_results", "limitations", "depends_on"]) {
    if (!Array.isArray(story[field])) fail(`missing array ${field}`);
  }
  for (const field of ["files_likely_affected", "acceptance_criteria"]) {
    if (!story[field]?.length) fail(`empty ${field}`);
  }
  if (story.status === "BLOCKED" && !story.blocker?.trim()) fail("BLOCKED requires an actionable blocker");
  if (["COMPLETED", "VERIFIED_EXTERNALLY"].includes(story.status)) {
    if (!story.verification_note?.startsWith("evidence:")) fail("completion requires evidence");
    if (story.blocker) fail("completion cannot conceal a blocker");
    for (const field of ["implementation", "unit_tests", "integration_tests", "security_tests", "test_results"]) {
      if (!story[field]?.length) fail(`completion requires ${field}`);
    }
  }
  if (story.status === "VERIFIED_EXTERNALLY" && (!story.external_verification?.environment || !story.external_verification?.evidence || !story.external_verification?.verified_at)) {
    fail("external verification requires actual environment, evidence and date");
  }
  return errors;
}
