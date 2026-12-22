// An axios error carries the whole request, including the Authorization header / API token.
// Never print or serialise the error object itself: use this one-line description instead.
interface HttpErr { isAxiosError?: boolean; message?: string; code?: string; stack?: string; config?: { method?: string; url?: string }; response?: { status?: number; data?: unknown } }

export const isHttpError = (err: unknown): boolean => !!(err as HttpErr | null)?.isAxiosError

export function describeError(err: unknown): string {
  const e = (err ?? {}) as HttpErr
  if (isHttpError(err)) {
    const url = String(e.config?.url ?? '').split('?')[0]
    return `HTTP request failed: ${String(e.config?.method ?? '').toUpperCase()} ${url} -> ${e.response?.status ?? e.code ?? 'network error'}`
  }
  return err instanceof Error ? (err.stack ?? err.message) : String(err)
}
