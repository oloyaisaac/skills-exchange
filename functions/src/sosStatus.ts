// R10-P2-03: say what actually happened with an emergency alert.
//
// The app told the person "Live GPS location & job telemetry broadcasted to local emergency contacts
// and platform security" the instant the button was pressed — before any message left the platform.
// The server-side trigger writes the real outcome to `sosIncidents.dispatch` (SENT / NO_RECIPIENTS /
// FAILED), and the client never read it back, so a user could believe help had been contacted when
// nobody was.
//
// The wording lives here, on the server, so the app cannot invent a more comforting sentence than the
// evidence supports. The app displays `message` verbatim.

export type SosDispatchState =
  | "NOT_DISPATCHED"
  | "PENDING"
  | "SENT"
  | "PARTIAL"
  | "FAILED"
  | "NO_RECIPIENTS"
  /** REM-038: the raise was throttled or deduplicated, so no message was sent at all. */
  | "SUPPRESSED"
  | "STALE"
  | "UNKNOWN";

/** A dispatch that has not reported back within this window is treated as unconfirmed. */
export const DISPATCH_STALE_MS = 2 * 60 * 1000;

export interface SosDispatchDescription {
  state: SosDispatchState;
  /** Shown verbatim in the app. Never claims delivery that was not reported. */
  message: string;
  recipients: number;
  delivered: number;
  accepted?: number;
  attemptedAt: number | null;
  /** True when the person should be told to call emergency services themselves. */
  adviseDirectCall: boolean;
}

const DIRECT_CALL = "If you are in immediate danger, call the police or an ambulance yourself now.";

function asCount(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.floor(numeric) : 0;
}

/**
 * Turn the stored dispatch record into a sentence a person can act on.
 *
 * Anything the record does not prove is reported as unconfirmed: absent data is `PENDING` while the
 * alert is fresh, `STALE` after the window, `UNKNOWN` if the record is unrecognisable.
 */
export function describeSosDispatch(dispatch: unknown, now: number): SosDispatchDescription {
  if (!dispatch || typeof dispatch !== "object") {
    return {
      state: "NOT_DISPATCHED",
      message:
        "Your alert is recorded on this device but the platform has not confirmed any message yet. " +
        DIRECT_CALL,
      recipients: 0,
      delivered: 0,
      attemptedAt: null,
      adviseDirectCall: true,
    };
  }

  const record = dispatch as Record<string, unknown>;
  const status = typeof record.status === "string" ? record.status.toUpperCase() : "";
  const recipients = asCount(record.recipients);
  const delivered = asCount(record.delivered);
  const attemptedAtRaw = Number(record.attemptedAt);
  const attemptedAt = Number.isFinite(attemptedAtRaw) && attemptedAtRaw > 0 ? attemptedAtRaw : null;

  if (status === "SENT" || status === "PARTIAL") {
    // Old records misnamed provider acceptance `delivered`. Never promote that to handset proof.
    const accepted = asCount(record.accepted ?? record.delivered);
    const confirmed = asCount(record.deliveryConfirmed);
    const partial = accepted > 0 && recipients > accepted;
    return {
      state: accepted > 0 ? (partial ? "PARTIAL" : "SENT") : "UNKNOWN",
      message: accepted > 0
        ? `UgaText accepted emergency SMS for ${partial ? `${accepted} of ${recipients}` : accepted} contact${accepted === 1 ? "" : "s"}. ` +
          "Handset delivery and operator response are not confirmed. " + DIRECT_CALL
        : "The platform has not confirmed any emergency SMS acceptance. " + DIRECT_CALL,
      recipients,
      accepted,
      delivered: confirmed,
      attemptedAt,
      adviseDirectCall: true,
    };
  }

  if (status === "SUPPRESSED") {
    // REM-038: the raise was throttled or recognised as a duplicate of an incident already open on
    // this job. Saying "SENT" here would be the exact lie this module exists to prevent, and saying
    // nothing would leave the person believing help is on its way. The incident that was already
    // dispatched IS being handled, which is the fact worth stating.
    const reason = typeof record.suppressed === "string" ? record.suppressed.toUpperCase() : "";
    return {
      state: "SUPPRESSED",
      message:
        reason === "DUPLICATE"
          ? "This alarm repeats one already open on this job, so this duplicate was not sent. Do not assume the earlier message was delivered. " + DIRECT_CALL
          : reason === "THROTTLED"
            ? "Too many alerts were raised for this job participant in the last hour, so this one was not sent to operators. Earlier delivery is not confirmed. " + DIRECT_CALL
            : "The platform could not validate this emergency dispatch, so no new message was sent. " + DIRECT_CALL,
      recipients: 0,
      delivered: 0,
      attemptedAt,
      // Always true: a suppressed alert reached nobody new, so the person must not wait for one.
      adviseDirectCall: true,
    };
  }

  if (status === "NO_RECIPIENTS") {
    return {
      state: "NO_RECIPIENTS",
      // Two corrections live in this string. First it said "add an emergency contact in your
      // profile" while no such control existed -- so it pointed, mid-emergency, at a screen that
      // could not do what it said; it was then reduced to stating only what happened. But the
      // control does exist, under a different name: ProfileSettingsSheet collects a backup contact
      // (`backupContactPhone`), and REM-040 fixed the dispatch to read that field instead of the
      // never-written `emergencyContactPhone`. So the original instruction was RIGHT about the fix
      // and wrong about where it lived. It names the control now, because during an emergency the
      // difference between "nothing is on file" and "here is the one field to fill in" is the whole
      // point of the message.
      message:
        "No SMS was sent: no backup contact is on file for this account, and the platform's " +
        "alert numbers are not configured. " + DIRECT_CALL,
      recipients: 0,
      delivered: 0,
      attemptedAt,
      adviseDirectCall: true,
    };
  }

  if (status === "UNCONFIRMED") {
    const accepted = asCount(record.accepted);
    return { state: "UNKNOWN", recipients, accepted, delivered: asCount(record.deliveryConfirmed), attemptedAt,
      adviseDirectCall: true,
      message: `The outcome of ${asCount(record.uncertain)} emergency SMS attempt(s) is unconfirmed. ` +
        `${accepted} provider acceptance(s) were recorded. Do not assume failure, delivery or operator response. ` + DIRECT_CALL };
  }

  if (status === "FAILED") {
    return {
      state: "FAILED",
      message: `The emergency SMS could not be sent (${recipients} contact${recipients === 1 ? "" : "s"} tried). ` + DIRECT_CALL,
      recipients,
      delivered: 0,
      attemptedAt,
      adviseDirectCall: true,
    };
  }

  // No status yet: fresh is "pending", old is "the platform never confirmed".
  const age = attemptedAt === null ? null : now - attemptedAt;
  if (age === null || age < 0 || age <= DISPATCH_STALE_MS) {
    return {
      state: "PENDING",
      message: "Your alert reached the platform, but contact and operator response are not confirmed. " + DIRECT_CALL,
      recipients,
      delivered,
      attemptedAt,
      adviseDirectCall: true,
    };
  }
  if (status === "" || status === "PENDING" || status === "ATTEMPTING") {
    return {
      state: "STALE",
      message:
        "The platform has not confirmed that anyone was contacted. " + DIRECT_CALL,
      recipients,
      delivered,
      attemptedAt,
      adviseDirectCall: true,
    };
  }

  return {
    state: "UNKNOWN",
    message: "The dispatch result could not be read. " + DIRECT_CALL,
    recipients,
    delivered,
    attemptedAt,
    adviseDirectCall: true,
  };
}

/** True when the alert still needs the client to keep polling for a confirmed outcome. */
export function shouldKeepChecking(description: SosDispatchDescription): boolean {
  return description.state === "PENDING" || description.state === "NOT_DISPATCHED";
}

/** The chat line the app records once the outcome is known — it never says "help is on the way". */
export function dispatchChatMessage(description: SosDispatchDescription, clock: string): string {
  switch (description.state) {
    case "SENT":
      return `Emergency dispatch: ${description.message} (${clock})`;
    case "PARTIAL":
    case "FAILED":
    case "NO_RECIPIENTS":
    case "SUPPRESSED":
    case "STALE":
    case "UNKNOWN":
      return `Emergency dispatch: ${description.message} (${clock})`;
    case "PENDING":
    case "NOT_DISPATCHED":
      return `Emergency dispatch: not yet confirmed by the platform (${clock}).`;
  }
}
