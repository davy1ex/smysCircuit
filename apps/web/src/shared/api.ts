export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api' + path, { method, ...(body === undefined ? {} : { headers:{'content-type':'application/json'}, body:JSON.stringify(body) }) });
  const data = await res.json();
  if (!res.ok) throw new ApiError(data.message ?? 'Request failed',res.status,data.code);
  return data as T;
}
export function message(e: unknown) { return e instanceof Error ? e.message : 'Operation failed'; }
