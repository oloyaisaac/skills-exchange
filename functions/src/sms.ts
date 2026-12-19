// Bounded recipient validation shared by SOS dispatch. No provider calls or credentials.
export const SMS_MAX_RECIPIENTS = 20;

/** Accept a comma/space separated string or an array, keep plausible MSISDNs, de-duplicate. */
export function normalisePhoneList(input: unknown, max = SMS_MAX_RECIPIENTS): string[] {
  const values = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(/[,\s;]+/)
      : [];
  const seen = new Set<string>();
  const phones: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const phone = value.trim().replace(/[\s()-]/g, "");
    if (!/^\+?[0-9]{9,15}$/.test(phone)) continue;
    if (seen.has(phone)) continue;
    seen.add(phone);
    phones.push(phone);
    if (phones.length >= max) break;
  }
  return phones;
}
