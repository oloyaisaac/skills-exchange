import { describe, expect, it } from "vitest";
import { projectDisputeRows, projectKycRows, projectSupportRows, projectTrainingRows } from "./records";

describe("server-projected dashboard queue summaries", () => {
  it("uses generic KYC row labels and drops identifiers, names, NINs, and Storage paths", () => {
    const rows = projectKycRows({ rows: [{
      status: "SUBMITTED",
      createdAt: 1_000,
      deadline: 2_000,
      reviewType: "GUARANTOR",
      userId: "worker-012345",
      fullLegalName: "A Person",
      nationalIdNumber: "NIN-SECRET-42",
      idFrontStoragePath: "users/worker-012345/kyc/front.jpg",
      reviewFeedback: "private review note",
    }] });
    expect(rows[0]).toMatchObject({
      id: "kyc-1",
      label: "KYC item 1",
      status: "SUBMITTED",
      createdAt: 1_000,
      deadline: 2_000,
      detail: "Guarantor review pending",
    });
    expect(Object.keys(rows[0]).sort()).toEqual(["createdAt", "deadline", "detail", "id", "label", "status", "updatedAt"]);
    expect(JSON.stringify(rows)).not.toMatch(/worker-012345|A Person|NIN-SECRET|front\.jpg|private review note/);
  });

  it("projects training queue status and time without a worker identifier or training evidence", () => {
    const rows = projectTrainingRows({ rows: [{
      status: "IN_PROGRESS",
      createdAt: 1_500,
      userId: "worker_01",
      attendanceNotes: "private training note",
    }] });
    expect(rows[0]).toMatchObject({
      id: "training-1",
      label: "Training review 1",
      status: "IN_PROGRESS",
      createdAt: 1_500,
      detail: "Training review requested",
    });
    expect(JSON.stringify(rows)).not.toMatch(/worker_01|private training note/);
  });

  it("keeps only a validated dispute reference, case state, timing, and appeal state", () => {
    const rows = projectDisputeRows({ rows: [{
      reference: "DSP-261124-22A",
      status: "ESCALATED",
      createdAt: 1_000,
      updatedAt: 2_000,
      deadline: 3_000,
      appealState: "OVERTURNED",
      internalId: "internal-case-doc-id",
      reportedBy: "customer-uid",
      reportedUserId: "worker-uid",
      description: "private party statement",
      resolutionAmount: 900_000,
      evidencePath: "private/dispute/photo.jpg",
      appealGrounds: "private appeal grounds",
    }, {
      reference: "DSP-261124-23456789ABC",
      status: "OPEN",
    }] });
    expect(rows[0]).toMatchObject({
      id: "dispute-1",
      label: "DSP-261124-22A",
      status: "ESCALATED",
      detail: "Appeal overturned",
    });
    expect(rows[1].label).toBe("DSP-261124-23456789ABC");
    expect(JSON.stringify(rows)).not.toMatch(/internal-case-doc-id|customer-uid|worker-uid|private party statement|900000|photo\.jpg|appeal grounds/);
  });

  it("does not use malformed references or document IDs as dispute references", () => {
    const rows = projectDisputeRows({ rows: [{
      reference: "DSP-261124-II2",
      internalId: "internal_case_document_id",
      status: "OPEN",
    }] });
    expect(rows[0].label).toBe("Dispute case 1");
    expect(JSON.stringify(rows)).not.toContain("internal_case_document_id");
  });

  it("keeps only an opaque support reference and status/timestamps", () => {
    const rows = projectSupportRows({ rows: [{
      reference: "SUP-261124-2HF",
      status: "OPEN",
      createdAt: 1_000,
      updatedAt: 2_000,
      ownerUid: "customer-uid",
      subject: "Contains personal data",
      message: "private message",
      email: "person@example.invalid",
    }, {
      reference: "SUP-261124-23456789ABC",
      status: "OPEN",
    }] });
    expect(rows[0]).toMatchObject({
      id: "support-1",
      label: "SUP-261124-2HF",
      status: "OPEN",
      detail: "Queue summary only",
    });
    expect(rows[1].label).toBe("SUP-261124-23456789ABC");
    expect(JSON.stringify(rows)).not.toMatch(/customer-uid|personal data|private message|person@example/);
  });

  it("turns unknown statuses and malformed payloads into non-sensitive empty summaries", () => {
    expect(projectKycRows({ rows: [{ status: "NIN-SECRET-123", userId: "private-uid" }] })[0].status).toBe("UNKNOWN");
    expect(projectKycRows({ applications: [{ userId: "private-uid" }] })).toEqual([]);
    expect(projectTrainingRows(null)).toEqual([]);
    expect(projectDisputeRows({ rows: "not-an-array" })).toEqual([]);
    expect(projectSupportRows({ rows: [{ reference: "person@example.invalid", status: "OPEN" }] })[0].label).toBe("Support ticket 1");
  });
});
