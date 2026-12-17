/**
 * N10: decide WHO the new-job SMS alert goes to, and what it says.
 *
 * The `onJobCreated` trigger queried:
 *
 *     providers.where("neighborhood", "==", district)
 *              .where("kycStatus", "==", "APPROVED")
 *              .limit(10)
 *
 * and then read `data.momoNumber` off each match. Three separate defects made that dispatch
 * impossible:
 *
 *  1. `syncProviderToFirestore` never writes `kycStatus`, so the equality filter matched nothing.
 *     Every seeded provider and every client-synced one has kycStatus at its default, so the
 *     recipient list was empty on every job, forever. A missing-field equality in Firestore does
 *     not fail — it silently returns zero documents, which is why nothing ever reported it.
 *  2. It never writes `momoNumber` either, so even a matching document had no phone to send to.
 *  3. The message rendered the amount as `$`, but every amount in this platform is UGX. A worker
 *     told "$50,000" for a UGX 50,000 job would expect roughly 190x the money.
 *
 * The fix is NOT to start publishing phone numbers into the shared `providers` catalogue:
 * `firestore.rules` states that the synced fields "contain no phone number, NIN or payout data",
 * and queueing personal numbers in a world-readable-to-signed-in-users collection is exactly the
 * exfiltration path REM-010 closed. Instead the catalogue carries a per-district dispatch topic
 * name, and the phone numbers live in the notification provider (retired SMS gateway), which is what
 * a topic is for. Category-consistent workers are still the audience; the topic is only addressed
 * per district so a Kampala job does not wake Gulu.
 *
 * Everything here is pure so the routing and the wording are unit-testable without Firestore.
 */

/** The job facts the alert depends on, as they appear on `jobs/{id}`. */
export interface JobAlertFacts {
  district?: unknown;
  title?: unknown;
  budget?: unknown;
  currency?: unknown;
  category?: unknown;
}

/** A provider catalogue row, as far as dispatch cares. */
export interface ProviderDirectoryRow {
  neighborhood?: unknown;
  isActivated?: unknown;
  category?: unknown;
  dispatchTopic?: unknown;
  /** Only used by the narrow per-provider fallback; see `selectSmsRecipients`. */
  dispatchPhone?: unknown;
}

/** SMS transport is limited to a handful of numbers; 10 was already an arbitrary cap. */
export const MAX_SMS_RECIPIENTS = 10;

/** The only currency this platform denominates money in. */
export const JOB_CURRENCY = "UGX";

/** District used when a job carries no usable district. Matches the trigger's own default. */
export const DEFAULT_DISTRICT = "Sunnyside";

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Reduce a district/neighbourhood name to its comparable key.
 *
 * The two sides of the alert match are written by DIFFERENT code and never agreed:
 *
 *   - `pipeline` writes a job's `district` from a fixed picker list ("Nakawa", "Kawempe", ...),
 *     because the VM takes it from the filter state.
 *   - `LocationHelper.resolveNeighborhoodName` writes the provider's `neighborhood` from the
 *     Android geocoder, and appends a literal " District" suffix ("Nakawa District", and
 *     "Sunnyside District" on failure/absence of the geocoder).
 *
 * `where("neighborhood", "==", "Nakawa")` could therefore never match a row that says
 * "Nakawa District", so `selectSmsRecipients` found zero candidates for every job -- the same
 * silent-zero-recipient failure N10 fixed for `kycStatus`, one field over.
 *
 * Case, padding and that suffix are what actually vary, so they are what get folded. Nothing else
 * is guessed: a genuine mismatch still mismatches rather than being coerced into a match.
 */
function districtKey(value: unknown): string {
  return asText(value)
    .toLowerCase()
    .replace(/\s+district\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The district a job belongs to, reduced to the key the catalogue is compared against. */
export function jobDistrict(job: JobAlertFacts): string {
  const district = asText(job.district);
  return district.length > 0 ? district : DEFAULT_DISTRICT;
}

/** True when a provider's neighbourhood and a job's district name the same place. */
export function isSameDistrict(neighborhood: unknown, district: unknown): boolean {
  const a = districtKey(neighborhood);
  const b = districtKey(district);
  return a.length > 0 && a === b;
}

/**
 * The amount as it must be shown to a Ugandan worker: whole shillings, UGX, no floating point.
 *
 * `budget` is a Firestore number and may legitimately be fractional or absent; a non-finite or
 * negative value is reported as 0 rather than rendering "NaN" or a negative price to a worker.
 */
export function formatJobAmountUgx(budget: unknown): string {
  const value = typeof budget === "number" ? budget : Number(budget);
  if (!Number.isFinite(value) || value < 0) return `UGX 0`;
  const whole = Math.round(value);
  return `UGX ${whole.toLocaleString("en-UG")}`;
}

/**
 * The alert text.
 *
 * Deliberately does NOT include the address: the trigger already sent the district only, and a job
 * document carries the resident's exact street address and landmark directions, which must not be
 * broadcast to every worker in the district.
 */
export function buildJobSmsMessage(job: JobAlertFacts): string {
  const title = asText(job.title) || "Urgent Home Repair";
  const district = jobDistrict(job);
  // The platform is single-currency; a job document saying something else is a data defect, and
  // quoting it in another currency is worse than quoting the platform's own.
  const currency = asText(job.currency).toUpperCase();
  const amount =
    currency === "" || currency === JOB_CURRENCY
      ? formatJobAmountUgx(job.budget)
      : `${currency} ${String(job.budget ?? 0)}`;
  return `[SkillsExchange Alert] New ${district} Job: '${title}' (${amount}). Open app or reply YES to bid.`;
}

/**
 * N10: the per-district dispatch topic for a district.
 *
 * Derived rather than stored when a row has none, so the trigger works for a catalogue synced
 * before this fix. Kept to the character set FCM/AT topic names accept: letters, digits, and the
 * four separators below (no `/`, no spaces).
 */
export function districtDispatchTopic(district: string): string {
  const slug = asText(district)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `district_${slug.length > 0 ? slug : "unknown"}`;
}

export interface SmsRecipientSelection {
  /** Topic names to broadcast to. Empty when nothing is addressable. */
  topics: string[];
  /** Individual numbers, only from the narrow opt-in fallback. */
  phones: string[];
}

/**
 * Choose the recipients for a new job alert.
 *
 * Two sources, in priority order:
 *
 *  1. **District topics** — every activated provider in the job's district contributes its
 *     `dispatchTopic` (or the derived default). These are names, not personal data, so publishing
 *     them in the catalogue exposes nobody. This is the path that actually delivers: a topic
 *     reaches every subscriber, whether or not their row was among the first ten returned.
 *  2. **Per-provider numbers** — only from a row that explicitly carries `dispatchPhone`. This is
 *     the narrow, opt-in escape hatch for a deployment that has no topic support; it is NOT the
 *     `momoNumber` field, because a payout number is not consent to receive marketing SMS.
 *
 * A row is a candidate when it is in the district and is not explicitly deactivated. The old code
 * also required `kycStatus == "APPROVED"`, but that field is never written — so requiring it here
 * would reproduce the silent zero-recipient bug. Activation (`isActivated`) is the admin-controlled
 * gate that `setWorkerActivationStatus` actually writes, so it is the one used.
 */
export function selectSmsRecipients(
  job: JobAlertFacts,
  providers: readonly ProviderDirectoryRow[],
  limit: number = MAX_SMS_RECIPIENTS
): SmsRecipientSelection {
  const district = jobDistrict(job);
  const topics: string[] = [];
  const phones: string[] = [];

  for (const row of providers) {
    if (topics.length >= limit) break;
    // Deactivated workers must not be woken: `setWorkerActivationStatus(false)` is a suspension.
    if (row?.isActivated === false) continue;
    if (!isSameDistrict(row?.neighborhood, district)) continue;

    const explicitTopic = asText(row?.dispatchTopic);
    const topic = explicitTopic.length > 0 ? explicitTopic : districtDispatchTopic(district);
    if (!topics.includes(topic)) topics.push(topic);

    const phone = asText(row?.dispatchPhone);
    if (phone.length > 0 && !phones.includes(phone) && phones.length < limit) {
      phones.push(phone);
    }
  }

  return { topics, phones };
}
