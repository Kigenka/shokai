export interface RetryOptions { sleep?: (ms: number) => Promise<void> }
export function withTransientRetry<T extends { status: number; body?: ReadableStream | null }>(
  operation: (signal: AbortSignal) => Promise<T>, options?: RetryOptions): Promise<T>;
export function retryingFetch(fetchFn: typeof fetch, options?: RetryOptions): typeof fetch;
