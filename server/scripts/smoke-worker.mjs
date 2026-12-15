/**
 * Smoke do Worker no emulador (`wrangler dev`, sem conta Cloudflare).
 * Gera um par RSA, serve o JWKS em 127.0.0.1, sobe o Worker com um banco
 * temporário e exercita as rotas com mais de 100 itens por operação.
 * Sai com código 1 na primeira falha. Requer `client/dist` (rode `npm run build`).
 */
import { spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEAM = 'smoke.cloudflareaccess.com';
const AUD = 'smoke-aud';
const COUNT = 150;

const out = (line) => process.stdout.write(`${line}\n`);

class SmokeError extends Error {}
function check(condition, label, detail = '') {
  if (!condition) throw new SmokeError(`${label} ${detail}`.trim());
  out(`ok   ${label}`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// ---- Access de mentira: chave e JWKS gerados agora, nunca gravados ----------
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'smoke' }] });
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const head = b64({ alg: 'RS256', kid: 'smoke' });
const body = b64({ iss: `https://${TEAM}`, aud: [AUD], exp: Math.floor(Date.now() / 1000) + 3600 });
const token = `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;

const certs = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' }).end(jwks);
});
await new Promise((resolve) => certs.listen(0, '127.0.0.1', resolve));
const certsUrl = `http://127.0.0.1:${certs.address().port}/certs`;

// ---- wrangler dev ----------------------------------------------------------
const wranglerBin = path.join(path.dirname(createRequire(import.meta.url).resolve('wrangler/package.json')), 'bin/wrangler.js');
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const persist = fs.mkdtempSync(path.join(os.tmpdir(), 'finance-smoke-'));
const logs = [];
const wrangler = spawn(
  process.execPath,
  [
    wranglerBin, 'dev',
    '--ip', '127.0.0.1', '--port', String(port),
    '--persist-to', persist,
    '--show-interactive-dev-session=false',
    '--var', `ACCESS_TEAM_DOMAIN:${TEAM}`,
    '--var', `ACCESS_AUD:${AUD}`,
    '--var', `ACCESS_CERTS_URL:${certsUrl}`,
  ],
  // Grupo próprio: o stop derruba o wrangler e o workerd que ele abre.
  { cwd: serverDir, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
);
const exited = new Promise((resolve) => wrangler.once('exit', resolve));
for (const stream of [wrangler.stdout, wrangler.stderr]) stream.on('data', (chunk) => logs.push(String(chunk)));

function killGroup(signal) {
  try {
    process.kill(-wrangler.pid, signal);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}

async function stop() {
  certs.close();
  killGroup('SIGTERM');
  const timeout = new Promise((resolve) => setTimeout(resolve, 10_000, 'timeout'));
  if ((await Promise.race([exited, timeout])) === 'timeout') killGroup('SIGKILL');
  fs.rmSync(persist, { recursive: true, force: true });
}

async function call(method, route, { json, form, auth = true } = {}) {
  const headers = new Headers();
  if (auth) headers.set('Cf-Access-Jwt-Assertion', token);
  if (json !== undefined) headers.set('content-type', 'application/json');
  const response = await fetch(base + route, {
    method,
    headers,
    body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  let data = buffer;
  if ((response.headers.get('content-type') ?? '').includes('json')) data = JSON.parse(buffer.toString('utf8'));
  return { status: response.status, data };
}

async function waitReady() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (wrangler.exitCode !== null) throw new SmokeError(`wrangler dev saiu com código ${wrangler.exitCode}`);
    try {
      await fetch(`${base}/api/health`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new SmokeError('wrangler dev não respondeu em 90 s');
}

function fileForm(name, type, content) {
  const form = new FormData();
  form.append('file', new Blob([content], { type }), name);
  return form;
}

// Linha digitável válida e um PDF mínimo com ela no texto.
function boletoLine() {
  const mod10 = (digits) => {
    let sum = 0;
    let weight = 2;
    for (let i = digits.length - 1; i >= 0; i--) {
      const product = Number(digits[i]) * weight;
      sum += product > 9 ? product - 9 : product;
      weight = weight === 2 ? 1 : 2;
    }
    return (10 - (sum % 10)) % 10;
  };
  const mod11 = (digits) => {
    let sum = 0;
    let weight = 2;
    for (let i = digits.length - 1; i >= 0; i--) {
      sum += Number(digits[i]) * weight;
      weight = weight === 9 ? 2 : weight + 1;
    }
    const rest = 11 - (sum % 11);
    return [0, 10, 11].includes(rest) ? 1 : rest;
  };
  const bank = '3419';
  const free = '1090012345678901234567890';
  const dueAndValue = '16410000035664';
  const a = bank + free.slice(0, 5);
  const b = free.slice(5, 15);
  const c = free.slice(15, 25);
  return `${a}${mod10(a)}${b}${mod10(b)}${c}${mod10(c)}${mod11(bank + dueAndValue + free)}${dueAndValue}`;
}

function boletoPdf(line) {
  const stream = `BT /F1 12 Tf 50 700 Td (${line}) Tj ET`;
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj${object}endobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}

async function run() {
  await waitReady();

  const anonymous = await call('GET', '/api/meta', { auth: false });
  check(anonymous.status === 401, 'sem token: 401', `(${anonymous.status})`);

  const meta = await call('GET', '/api/meta');
  check(meta.status === 200, 'com token: /api/meta 200', `(${meta.status} ${JSON.stringify(meta.data).slice(0, 200)})`);

  const index = await call('GET', '/', { auth: false });
  check(index.status === 200 && String(index.data).includes('id="root"'), 'client: index.html', `(${index.status})`);

  const category = await call('POST', '/api/categories', { json: { name: 'Alimentação' } });
  check(category.status === 201, 'categoria criada', `(${category.status})`);
  const duplicate = await call('POST', '/api/categories', { json: { name: 'Alimentação' } });
  check(duplicate.status === 409, 'categoria duplicada: 409', `(${duplicate.status} ${JSON.stringify(duplicate.data)})`);

  const rows = Array.from({ length: COUNT }, (_, i) => `01/12/2026;01/12/2026;Item ${i};-${(i % 90) + 1},00;Banco;Cat${i % 7}`);
  rows.push('02/12/2026;02/12/2026;Café da manhã;-25,00;Banco;Alimentação');
  const csv = `Data da compra;Vencimento;Descrição;Valor;Forma de pagamento;Categoria\n${rows.join('\n')}\n`;
  const imported = await call('POST', '/api/imports', { form: fileForm('smoke.csv', 'text/csv', csv) });
  check(
    imported.status === 201 && imported.data.importedRows === COUNT + 1,
    `importar ${COUNT + 1} linhas`,
    `(${imported.status} ${JSON.stringify(imported.data).slice(0, 300)})`,
  );

  const list = await call('GET', '/api/transactions?pageSize=200&year=2026');
  const listed = list.data.rows ?? [];
  check(list.status === 200 && listed.length === COUNT + 1, 'listar pageSize=200', `(${list.status} ${listed.length})`);

  const items = listed.filter((row) => row.description.startsWith('Item ')).map((row) => row.id);
  const updated = await call('PATCH', '/api/transactions/bulk', { json: { ids: items, categoryId: category.data.id } });
  check(updated.status === 200 && updated.data.updated === COUNT, `alterar ${COUNT} em lote`, `(${updated.status} ${JSON.stringify(updated.data)})`);

  const search = await call('GET', '/api/transactions?search=cafe');
  check(
    search.status === 200 && search.data.rows?.length === 1 && search.data.rows[0].description === 'Café da manhã',
    'buscar sem acento',
    `(${search.status} ${JSON.stringify(search.data).slice(0, 200)})`,
  );

  const deleted = await call('POST', '/api/transactions/bulk-delete', { json: { ids: items } });
  check(deleted.status === 200 && deleted.data.deleted === COUNT, `excluir ${COUNT} em lote`, `(${deleted.status} ${JSON.stringify(deleted.data)})`);

  const line = boletoLine();
  const pdf = boletoPdf(line);
  const read = await call('POST', '/api/bills/boleto/read', { form: fileForm('boleto.pdf', 'application/pdf', pdf) });
  check(read.status === 200 && JSON.stringify(read.data).includes(line), 'ler boleto PDF', `(${read.status} ${JSON.stringify(read.data).slice(0, 300)})`);

  const bills = [];
  for (let i = 0; i < COUNT; i++) {
    const created = await call('POST', '/api/bills', {
      json: { description: `Conta ${i}`, amount: '10,00', dueDate: '2026-12-20', categoryId: category.data.id },
    });
    if (created.status !== 201) check(false, `criar conta ${i}`, `(${created.status} ${JSON.stringify(created.data)})`);
    bills.push(created.data.bill.id);
  }
  out(`ok   criar ${COUNT} contas`);

  const attached = await call('POST', `/api/bills/${bills[0]}/attachments`, { form: fileForm('boleto.pdf', 'application/pdf', pdf) });
  check(attached.status === 201, 'anexar boleto PDF', `(${attached.status} ${JSON.stringify(attached.data)})`);
  const file = await call('GET', `/api/bills/${bills[0]}/attachments/${attached.data.attachment.id}`);
  check(file.status === 200 && Buffer.from(file.data).toString('latin1') === pdf, 'ler o anexo', `(${file.status})`);

  const paid = await call('POST', '/api/bills/bulk-pay', { json: { ids: bills, paidAt: '2026-12-14' } });
  check(paid.status === 200 && paid.data.updated === COUNT, `pagar ${COUNT} contas em lote`, `(${paid.status} ${JSON.stringify(paid.data)})`);
}

let failed = false;
try {
  await run();
  out('smoke do Worker: tudo certo');
} catch (error) {
  failed = true;
  out(`FALHA ${error instanceof SmokeError ? error.message : error?.stack ?? error}`);
  out('---- saída do wrangler dev ----');
  out(logs.join('').split('\n').filter((line) => line && !line.startsWith('AVVIO')).slice(-60).join('\n'));
} finally {
  await stop();
}
process.exit(failed ? 1 : 0);
