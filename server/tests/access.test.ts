import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { rejectRequest, type AccessEnv } from '../src/lib/access';

const HOST = 'time.cloudflareaccess.com';
const AUD = 'aud-de-teste';
const APP = 'https://finance.example.com';
const env: AccessEnv = { ACCESS_TEAM_DOMAIN: HOST, ACCESS_AUD: AUD };

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 });

const jwks = (kid = 'k1') => ({ keys: [{ ...pair.publicKey.export({ format: 'jwk' }), kid }] });
const certs = (kid = 'k1') => vi.fn<typeof fetch>(async () => Response.json(jwks(kid)));

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function token(claims: object = {}, key: KeyObject = pair.privateKey, header: object = {}): string {
  const head = b64({ alg: 'RS256', kid: 'k1', ...header });
  const body = b64({ iss: `https://${HOST}`, aud: [AUD], exp: Math.floor(Date.now() / 1000) + 60, ...claims });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
}

function request(jwt?: string, init: { method?: string; origin?: string; base?: string } = {}): Request {
  const headers = new Headers();
  if (jwt) headers.set('Cf-Access-Jwt-Assertion', jwt);
  if (init.origin) headers.set('Origin', init.origin);
  return new Request(`${init.base ?? APP}/api/meta`, { method: init.method ?? 'GET', headers });
}

async function status(req: Request, using: AccessEnv = env, fetchCerts: typeof fetch = certs()) {
  const response = await rejectRequest(req, using, fetchCerts);
  if (!response) return null;
  expect(await response.json()).toEqual({ error: expect.any(String) });
  return response.status;
}

describe('token do Cloudflare Access', () => {
  it('recusa tudo sem as variáveis do ambiente', async () => {
    expect(await status(request(token()), {})).toBe(401);
    expect(await status(request(token()), { ACCESS_TEAM_DOMAIN: HOST })).toBe(401);
    expect(await status(request(token()), { ACCESS_AUD: AUD })).toBe(401);
  });

  it('recusa sem token ou com token malformado', async () => {
    expect(await status(request())).toBe(401);
    expect(await status(request('abc'))).toBe(401);
    expect(await status(request('a.b.c'))).toBe(401);
  });

  it('recusa assinatura de outra chave', async () => {
    expect(await status(request(token({}, other.privateKey)))).toBe(401);
  });

  it('recusa alg diferente de RS256', async () => {
    const [, body] = token().split('.');
    expect(await status(request(`${b64({ alg: 'none', kid: 'k1' })}.${body}.`))).toBe(401);
    expect(await status(request(token({}, pair.privateKey, { alg: 'RS512' })))).toBe(401);
  });

  it('recusa iss, aud ou exp inválidos', async () => {
    expect(await status(request(token({ iss: 'https://outro.cloudflareaccess.com' })))).toBe(401);
    expect(await status(request(token({ aud: ['outro'] })))).toBe(401);
    expect(await status(request(token({ exp: Math.floor(Date.now() / 1000) - 1 })))).toBe(401);
    expect(await status(request(token({ exp: undefined })))).toBe(401);
  });

  it('libera o token válido, com as chaves do host do time', async () => {
    const fetchCerts = certs();
    expect(await status(request(token()), env, fetchCerts)).toBeNull();
    expect(await status(request(token({ aud: AUD })), env, fetchCerts)).toBeNull();
    const urls = fetchCerts.mock.calls.map((call) => String(call[0]));
    expect(urls.every((url) => url === `https://${HOST}/cdn-cgi/access/certs`)).toBe(true);
  });

  it('usa o cache e busca de novo o kid desconhecido no máximo uma vez por minuto', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const using = { ...env, ACCESS_TEAM_DOMAIN: 'cache.cloudflareaccess.com' };
      const jwt = (kid: string) => token({ iss: 'https://cache.cloudflareaccess.com' }, pair.privateKey, { kid });
      const first = certs('k1');
      expect(await status(request(jwt('k1')), using, first)).toBeNull();
      expect(await status(request(jwt('k1')), using, first)).toBeNull();
      expect(first).toHaveBeenCalledTimes(1);
      const rotated = certs('k2');
      expect(await status(request(jwt('k2')), using, rotated)).toBe(401);
      expect(rotated).not.toHaveBeenCalled();
      vi.advanceTimersByTime(60_000);
      expect(await status(request(jwt('k2')), using, rotated)).toBeNull();
      expect(rotated).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('busca as chaves de novo depois de uma hora', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const using = { ...env, ACCESS_TEAM_DOMAIN: 'ttl.cloudflareaccess.com' };
      const jwt = () => token({ iss: 'https://ttl.cloudflareaccess.com', exp: Math.floor(Date.now() / 1000) + 60 });
      const fetchCerts = certs();
      expect(await status(request(jwt()), using, fetchCerts)).toBeNull();
      vi.advanceTimersByTime(60 * 60_000 - 1);
      expect(await status(request(jwt()), using, fetchCerts)).toBeNull();
      expect(fetchCerts).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1);
      expect(await status(request(jwt()), using, fetchCerts)).toBeNull();
      expect(fetchCerts).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('busca as chaves com prazo de 5 segundos', async () => {
    const using = { ...env, ACCESS_TEAM_DOMAIN: 'prazo.cloudflareaccess.com' };
    const fetchCerts = certs();
    await rejectRequest(request(token({ iss: 'https://prazo.cloudflareaccess.com' })), using, fetchCerts);
    expect(fetchCerts.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('recusa quando o JWKS está fora do ar', async () => {
    const using = { ...env, ACCESS_TEAM_DOMAIN: 'fora.cloudflareaccess.com' };
    const jwt = token({ iss: 'https://fora.cloudflareaccess.com' });
    const offline: typeof fetch = async () => {
      throw new Error('offline');
    };
    const broken: typeof fetch = async () => new Response('erro', { status: 500 });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await status(request(jwt), using, offline)).toBe(401);
    expect(await status(request(jwt), using, broken)).toBe(401);
    log.mockRestore();
  });

  it('recusa gravação vinda de outra origem e aceita a própria', async () => {
    const post = (origin: string) => request(token(), { method: 'POST', origin });
    expect(await status(post('https://outro.example'))).toBe(403);
    expect(await status(post('null'))).toBe(403);
    expect(await status(post(APP))).toBeNull();
  });

  it('aceita ACCESS_CERTS_URL somente em localhost e 127.0.0.1', async () => {
    const override = (team: string) => `http://localhost:9999/${team}`;
    const run = async (base: string, team: string) => {
      const fetchCerts = certs();
      const using = { ...env, ACCESS_TEAM_DOMAIN: team, ACCESS_CERTS_URL: override(team) };
      await rejectRequest(request(token({ iss: `https://${team}` }), { base }), using, fetchCerts);
      return String(fetchCerts.mock.calls[0]?.[0]);
    };
    expect(await run('http://localhost:8787', 'a.cloudflareaccess.com')).toBe(override('a.cloudflareaccess.com'));
    expect(await run('http://127.0.0.1:8787', 'b.cloudflareaccess.com')).toBe(override('b.cloudflareaccess.com'));
    for (const [i, base] of [APP, 'https://localhost.example.com', 'https://127.0.0.1.example.com'].entries()) {
      const team = `c${i}.cloudflareaccess.com`;
      expect(await run(base, team)).toBe(`https://${team}/cdn-cgi/access/certs`);
    }
  });
});
