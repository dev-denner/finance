import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';

export interface AccessEnv {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /** Só vale em localhost: o teste com o emulador serve o próprio JWKS. */
  ACCESS_CERTS_URL?: string;
}

const keyCache = new Map<string, Map<string, KeyObject>>();

// shortcut: kid desconhecido sempre busca de novo; limitar a frequência se o Worker ficar acessível sem o Access na frente.
async function findKey(url: string, kid: string, fetchCerts: typeof fetch): Promise<KeyObject | undefined> {
  const cached = keyCache.get(url)?.get(kid);
  if (cached) return cached;
  const response = await fetchCerts(url);
  if (!response.ok) throw new Error(`JWKS respondeu ${response.status}`);
  const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid: string })[] };
  const fresh = new Map(keys.map((jwk) => [jwk.kid, createPublicKey({ key: jwk, format: 'jwk' })]));
  keyCache.set(url, fresh);
  return fresh.get(kid);
}

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

async function isValidToken(request: Request, env: AccessEnv, fetchCerts: typeof fetch): Promise<boolean> {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience } = env;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!team || !audience || !token) return false;

  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [head, body, signature] = parts;

  const local = ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname);
  const certsUrl = (local && env.ACCESS_CERTS_URL) || `https://${team}/cdn-cgi/access/certs`;

  try {
    const { alg, kid } = decode(head);
    if (alg !== 'RS256' || typeof kid !== 'string') return false;
    const key = await findKey(certsUrl, kid, fetchCerts);
    if (!key || !verify('RSA-SHA256', Buffer.from(`${head}.${body}`), key, Buffer.from(signature, 'base64url'))) {
      return false;
    }
    const { iss, aud, exp } = decode(body);
    return iss === `https://${team}` && [aud].flat().includes(audience) && typeof exp === 'number' && exp * 1000 > Date.now();
  } catch (error) {
    // Só o nome do erro: a mensagem de um JSON.parse pode repetir o conteúdo do token.
    console.error('Falha ao conferir o token do Access:', error instanceof Error ? error.name : 'erro');
    return false;
  }
}

/** `null` libera a requisição; senão devolve a resposta 401 ou 403. */
export async function rejectRequest(
  request: Request,
  env: AccessEnv,
  fetchCerts: typeof fetch = fetch,
): Promise<Response | null> {
  if (!(await isValidToken(request, env, fetchCerts))) {
    return Response.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 });
  }
  // O cookie do Access acompanha requisições de outros sites; o navegador informa a origem delas.
  const origin = request.headers.get('Origin');
  if (!['GET', 'HEAD'].includes(request.method) && origin !== null && origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origem não permitida.' }, { status: 403 });
  }
  return null;
}
