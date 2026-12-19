/**
 * The Firestore emulator can invalidate a transaction during a contended query read with gRPC3
 * instead of ABORTED(the SDK's normal transaction retry signal). Restart ONLY this identified read
 * failure, before report/freeze/audit writes. Do not retry commits, timeouts, arbitrary errors or
 * application rejections. The caller re-runs all authorization/duplicate checks on each attempt.
 */
class ClosedIncapacityQuery extends Error {
  constructor(readonly original: unknown) { super("incapacity query transaction closed before writes"); }
}
export function restartClosedIncapacityQuery(error: unknown): never {
  const failure = error as { code?: unknown; message?: unknown } | null;
  if (failure?.code === 3 && typeof failure.message === "string" &&
      /(?:^|\s)Transaction is invalid or closed\.?$/.test(failure.message)) {
    throw new ClosedIncapacityQuery(error);
  }
  throw error;
}
export async function runIncapacityTransaction<T>(attempt: () => Promise<T>): Promise<T> {
  for (let index = 0; ; index++) {
    try { return await attempt(); }
    catch (error) {
      if (!(error instanceof ClosedIncapacityQuery)) throw error;
      if (index >= 2) throw error.original;
    }
  }
}
