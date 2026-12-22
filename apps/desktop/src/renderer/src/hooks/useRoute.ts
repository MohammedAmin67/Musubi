import { useSyncExternalStore } from 'react';

/**
 * Hash routing only. The Electron main process trusts a renderer URL by its pathname,
 * so history-API routing (pushState) would be rejected; the hash is ignored there.
 */
export interface Route {
  path: string;
  params: URLSearchParams;
}

let cachedRaw: string | null = null;
let cachedRoute: Route = { path: '/', params: new URLSearchParams() };

function getSnapshot(): Route {
  const raw = window.location.hash.replace(/^#/, '');
  if (raw !== cachedRaw) {
    const [path = '', query = ''] = raw.split('?');
    cachedRaw = raw;
    cachedRoute = { path: path || '/', params: new URLSearchParams(query) };
  }
  return cachedRoute;
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function navigate(path: string, options?: { params?: Record<string, string>; replace?: boolean }): void {
  const query = options?.params ? `?${new URLSearchParams(options.params).toString()}` : '';
  const hash = `#${path}${query}`;
  if (options?.replace) window.location.replace(hash);
  else window.location.hash = hash;
}
