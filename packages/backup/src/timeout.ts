/** Longest an upload or download may take, under the 5 minutes a Vercel function gets. */
export const TRANSFER_MS = 240_000;

/** Runs one call to an outside service, body included, and says it timed out when it takes longer than `ms`. */
export async function withTimeout<T>(what: string, ms: number, run: (signal: AbortSignal) => Promise<T>) {
  const signal = AbortSignal.timeout(ms);
  try {
    return await run(signal);
  } catch (err) {
    // The S3 client names its own connection timeout TimeoutError too.
    if (signal.aborted || (err instanceof Error && err.name === "TimeoutError")) throw new Error(`${what} timed out.`, { cause: err });
    throw err;
  }
}
