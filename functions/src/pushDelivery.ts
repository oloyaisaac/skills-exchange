/** Private push envelope and bounded registration evidence. Provider acceptance is not receipt. */
export function privatePushEnvelope(input: {
  uid: string; title: string; body: string; data: Record<string, string>; now: number;
}) {
  const expiresAt = Number(input.data.expiresAt);
  const remaining = Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt - input.now : 60 * 60_000;
  if (remaining <= 0) return null;
  return {
    // Data-only prevents Android's background auto-display from bypassing the account check.
    data: { ...input.data, recipientUid: input.uid, title: input.title, body: input.body },
    android: { priority: "high" as const, ttl: Math.min(60 * 60_000, Math.floor(remaining)) },
  };
}

export function registrationEvidence(rows: readonly {token?: unknown; updatedAt?: unknown; notificationsAllowed?: unknown}[], now: number) {
  const timestamps = rows.filter(row => typeof row.token === "string" && row.token.length >= 20 && row.notificationsAllowed === true)
    .map(row => row.updatedAt)
    .filter((time): time is number => typeof time === "number" && Number.isFinite(time) && time > 0 && time <= now);
  return { hasPushToken: timestamps.length > 0,
    lastTokenRegistrationAt: timestamps.length ? Math.max(...timestamps) : undefined };
}
