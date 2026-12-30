/** Called when the server says the sign-in has ended. */
let onSignedOut = () => {};
export const whenSignedOut = (run: () => void) => { onSignedOut = run; };

export async function api<T = null>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, method === 'GET' ? {} : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('Could not reach the site. Please check your connection.');
  }
  const data = await res.json().catch(() => undefined);
  if (res.ok && data !== undefined) return data as T;
  if (res.status === 401 && !path.startsWith('auth/')) onSignedOut();
  throw new Error(data?.error ?? 'Something went wrong. Please try again.');
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');
