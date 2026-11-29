import { setTimeout as delay } from "node:timers/promises";

const transientStatus = new Set([408, 429, 502, 503, 504]);
const transientCode = new Set(["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"]);

function transient(error) {
  return transientCode.has(error?.code) || transientCode.has(error?.cause?.code) ||
    error?.name === "TimeoutError" || (error instanceof TypeError && error.message === "fetch failed");
}

export async function withTransientRetry(operation, { sleep = delay } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await operation(AbortSignal.timeout(15000));
      if (attempt === 2 || !transientStatus.has(response.status)) return response;
      await response.body?.cancel().catch(() => {});
    } catch (error) {
      if (attempt === 2 || !transient(error)) throw error;
    }
    await sleep(1000 * 2 ** attempt);
  }
}

export function retryingFetch(fetchFn, options) {
  return (url, init) => withTransientRetry((timeout) => fetchFn(url, {
    ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  }), options);
}
