import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';

describe('sessão expirada (401)', () => {
  const reload = vi.fn();
  const storage = new Map<string, string>();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    reload.mockReset();
    storage.clear();
    vi.stubGlobal('window', { location: { reload } });
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const respond = (status: number) =>
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x' }, { status })));

  it('recarrega a página no máximo uma vez por minuto', async () => {
    respond(401);
    await expect(api.getMeta()).rejects.toBeInstanceOf(ApiError);
    await expect(api.getMeta()).rejects.toBeInstanceOf(ApiError);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    await expect(api.getMeta()).rejects.toBeInstanceOf(ApiError);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('não recarrega em outros erros', async () => {
    respond(403);
    await expect(api.getMeta()).rejects.toMatchObject({ status: 403 });
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('cabeçalhos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('identifica toda chamada como XHR, para o Access responder 401 em vez de redirecionar', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({}));
    vi.stubGlobal('fetch', fetchMock);
    await api.getMeta();
    await api.previewBillsImport(new File(['a'], 'a.csv'));
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get('X-Requested-With')).toBe('XMLHttpRequest');
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
