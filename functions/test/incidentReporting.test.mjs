import test from "node:test";
import assert from "node:assert/strict";

import {
  IMMEDIATE_ACTION_BY_SEVERITY,
  beginInvestigation,
  decideIncident,
  fileIncident,
  isFrozenForSafety,
  publicIncidentView,
  slaBreaches,
  triage,
} from "../lib/incidentReporting.js";
import { buildEnforcement, buildEnforcementState } from "../lib/enforcement.js";
const NOW = Date.parse("2026-06-01T09:00:00Z");
const HOUR = 3_600_000;

const base = (over = {}) => ({
  incidentId: "INC-1",
  reporterUid: "client-1",
  subjectUid: "provider-9",
  jobId: "job-1",
  type: "harassment",
  severity: "MEDIUM",
  narrative: "The provider shouted at me and refused to leave the compound.",
  evidenceRefs: ["sha256:abc"],
  createdAt: NOW,
  ...over,
});

const SLA = { LOW: 72, MEDIUM: 24, HIGH: 4, CRITICAL: 1 };

test("a report is accepted and starts in REPORTED", () => {
  const { report } = fileIncident(base());
  assert.equal(report.status, "REPORTED");
  assert.equal(report.reporterUid, "client-1");
  assert.deepEqual(report.evidenceRefs, ["sha256:abc"]);
});

test("HIGH and CRITICAL severities produce an immediate action", () => {
  assert.equal(IMMEDIATE_ACTION_BY_SEVERITY.LOW, "NONE");
  assert.equal(IMMEDIATE_ACTION_BY_SEVERITY.MEDIUM, "NONE");
  assert.equal(IMMEDIATE_ACTION_BY_SEVERITY.HIGH, "FREEZE_ACCOUNT");
  assert.equal(IMMEDIATE_ACTION_BY_SEVERITY.CRITICAL, "FREEZE_AND_PAGE_SAFETY_OFFICER");

  assert.equal(fileIncident(base({ severity: "HIGH" })).immediateAction, "FREEZE_ACCOUNT");
  assert.equal(fileIncident(base({ severity: "CRITICAL" })).immediateAction, "FREEZE_AND_PAGE_SAFETY_OFFICER");
});

test("a report needs no job, no subject and no evidence", () => {
  const input = {
    incidentId: "INC-2",
    reporterUid: "u",
    type: "unsafe_conditions",
    severity: "LOW",
    narrative: "The address given was an empty plot with no lighting and I did not feel safe.",
    createdAt: NOW,
  };
  const { report } = fileIncident(input);
  assert.equal(report.subjectUid, undefined);
  assert.equal(report.jobId, undefined);
  assert.deepEqual(report.evidenceRefs, []);

  assert.equal(fileIncident({ ...input, incidentId: "INC-HIGH", severity: "HIGH" }).immediateAction, "NONE");
  assert.equal(
    fileIncident({ ...input, incidentId: "INC-CRITICAL", severity: "CRITICAL" }).immediateAction,
    "PAGE_SAFETY_OFFICER",
  );
});

test("a short narrative is refused", () => {
  assert.throws(() => fileIncident(base({ narrative: "bad" })), /at least 20 characters/);
});

test("an over-long narrative is refused", () => {
  assert.throws(() => fileIncident(base({ narrative: "x".repeat(4_001) })), /limited to/);
});

test("an unknown type or severity is refused", () => {
  assert.throws(() => fileIncident(base({ type: "rude" })), /unknown incident type/);
  assert.throws(() => fileIncident(base({ severity: "SEVERE" })), /unknown severity/);
});

test("a report cannot name its own author", () => {
  assert.throws(() => fileIncident(base({ subjectUid: "client-1" })), /cannot name its own author/);
});

test("a report must record who filed it", () => {
  assert.throws(() => fileIncident(base({ reporterUid: " " })), /who filed it/);
});

test("triage assigns an owner and a severity-driven deadline", () => {
  const { report } = fileIncident(base({ severity: "HIGH" }));
  const t = triage({ report, assignedTo: "safety-1", now: NOW, slaHours: SLA });
  assert.equal(t.status, "TRIAGED");
  assert.equal(t.dueAt, NOW + 4 * HOUR);
});

test("triage requires a named owner and a configured SLA", () => {
  const { report } = fileIncident(base());
  assert.throws(() => triage({ report, assignedTo: "", now: NOW, slaHours: SLA }), /named owner/);
  assert.throws(() => triage({ report, assignedTo: "a", now: NOW, slaHours: { ...SLA, MEDIUM: 0 } }), /no SLA configured/);
});

test("triage cannot be applied twice", () => {
  const { report } = fileIncident(base());
  const t = triage({ report, assignedTo: "a", now: NOW, slaHours: SLA });
  assert.throws(() => triage({ report: t, assignedTo: "b", now: NOW, slaHours: SLA }), /only a newly reported/);
});

test("investigation starts only from triage", () => {
  const { report } = fileIncident(base());
  assert.throws(() => beginInvestigation(report), /starts from TRIAGED/);
  const t = triage({ report, assignedTo: "a", now: NOW, slaHours: SLA });
  assert.equal(beginInvestigation(t).status, "INVESTIGATING");
});

test("a decision requires an investigation", () => {
  const { report } = fileIncident(base());
  assert.throws(
    () => decideIncident({ report, outcome: "NO_ACTION", rationale: "x".repeat(40), decidedBy: "a", now: NOW }),
    /requires an investigation/,
  );
});

test("ACTION_TAKEN requires an enforcement reference", () => {
  const inv = beginInvestigation(triage({ report: fileIncident(base()).report, assignedTo: "a", now: NOW, slaHours: SLA }));
  assert.throws(
    () => decideIncident({ report: inv, outcome: "ACTION_TAKEN", rationale: "Substantiated by two witnesses and the job log.", decidedBy: "a", now: NOW }),
    /enforcement record/,
  );
});

test("ACTION_TAKEN closes with the enforcement reference recorded", () => {
  const inv = beginInvestigation(triage({ report: fileIncident(base()).report, assignedTo: "a", now: NOW, slaHours: SLA }));
  const closed = decideIncident({
    report: inv,
    outcome: "ACTION_TAKEN",
    rationale: "Substantiated by two witnesses and the job log.",
    enforcementRef: "ENF-9",
    decidedBy: "safety-1",
    now: NOW + 2 * HOUR,
  });
  assert.equal(closed.status, "CLOSED");
  assert.equal(closed.decision.enforcementRef, "ENF-9");
});

test("a no-action decision requires a real rationale", () => {
  const inv = beginInvestigation(triage({ report: fileIncident(base()).report, assignedTo: "a", now: NOW, slaHours: SLA }));
  assert.throws(
    () => decideIncident({ report: inv, outcome: "NO_ACTION", rationale: "nothing", decidedBy: "a", now: NOW }),
    /substantive rationale/,
  );
});

test("an enforcement reference cannot be attached to a no-action outcome", () => {
  const inv = beginInvestigation(triage({ report: fileIncident(base()).report, assignedTo: "a", now: NOW, slaHours: SLA }));
  assert.throws(
    () => decideIncident({ report: inv, outcome: "NO_ACTION", rationale: "Confirmed the claim was a misunderstanding about timing.", enforcementRef: "E", decidedBy: "a", now: NOW }),
    /cannot be attached/,
  );
});

test("a rejected report is marked rejected, not closed", () => {
  const inv = beginInvestigation(triage({ report: fileIncident(base()).report, assignedTo: "a", now: NOW, slaHours: SLA }));
  const r = decideIncident({ report: inv, outcome: "REJECTED", rationale: "Duplicate of incident INC-0 already under investigation.", decidedBy: "a", now: NOW });
  assert.equal(r.status, "REJECTED");
});

test("the public view hides the reporter and the incident id", () => {
  const { report } = fileIncident(base());
  const view = publicIncidentView(report);
  assert.deepEqual(Object.keys(view).sort(), ["severity", "status", "type"]);
  assert.equal(JSON.stringify(view).includes("client-1"), false);
  assert.equal(JSON.stringify(view).includes("INC-1"), false);
});

test("breached SLAs are surfaced and closed incidents are not", () => {
  const open = triage({ report: fileIncident(base({ incidentId: "A" })).report, assignedTo: "a", now: NOW, slaHours: SLA });
  const closed = decideIncident({
    report: beginInvestigation(
      triage({ report: fileIncident(base({ incidentId: "B" })).report, assignedTo: "a", now: NOW, slaHours: SLA }),
    ),
    outcome: "NO_ACTION", rationale: "No breach found after reviewing the job records.", decidedBy: "a", now: NOW,
  });
  const breaches = slaBreaches([open, closed], NOW + 48 * HOUR);
  assert.deepEqual(breaches.map((b) => b.incidentId), ["A"]);
});

test("safety freeze reads the canonical aggregate and expires by clock comparison", () => {
  const record = buildEnforcement({
    enforcementRef: "ENF-1",
    targetUid: "provider-9",
    action: "SUSPENSION",
    policyRef: "SAFETY_INCIDENT",
    evidenceRef: "INC-1",
    actorUid: "safety-1",
    issuedAt: NOW,
    expiresAt: NOW + 72 * HOUR,
    appealable: true,
  });
  const state = buildEnforcementState([record], "provider-9", 1);
  assert.equal(isFrozenForSafety({ uid: "provider-9", enforcementState: state, now: NOW + HOUR }), true);
  assert.equal(isFrozenForSafety({ uid: "provider-9", enforcementState: state, now: NOW + 100 * HOUR }), false);
  assert.equal(isFrozenForSafety({
    uid: "provider-8", enforcementState: buildEnforcementState([], "provider-8", 1), now: NOW + HOUR,
  }), false, "another account's canonical projection remains independent");
  assert.equal(isFrozenForSafety({ uid: "provider-8", enforcementState: undefined, now: NOW + HOUR }), true,
    "a missing subject projection fails closed rather than treating the unknown UID as safe");
  assert.equal(isFrozenForSafety({ uid: "provider-9", enforcementState: { ...state, revision: -1 }, now: NOW + HOUR }), true,
    "a malformed aggregate remains fail-closed");
});
