export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api' + path, { method, ...(body === undefined ? {} : { headers:{'content-type':'application/json'}, body:JSON.stringify(body) }) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message ?? 'Request failed');
  return data as T;
}
export function message(e: unknown) { return e instanceof Error ? e.message : 'Operation failed'; }
