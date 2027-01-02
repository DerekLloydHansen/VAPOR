// The login and storage for VAPOR and 101 Attack Patterns. It runs on Cloudflare Workers with a D1 database.
// A student signs in with Google, and this hands the browser a random key that it sends along with every later request.
const DAYS = 180; // how long a login lasts
const MOST_DIAGRAM = 1_000_000, MOST_TOTAL = 20_000_000, MOST_PROGRESS = 200_000; // characters: one diagram, all diagrams of one student, one student's progress

const TABLES = [
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, created TEXT NOT NULL, seen TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS logins (key TEXT PRIMARY KEY, user TEXT NOT NULL, ends INTEGER NOT NULL) WITHOUT ROWID',
  // "rev" goes up with every save. A browser says which one it started from, so two computers cannot overwrite each other.
  "CREATE TABLE IF NOT EXISTS diagrams (user TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL DEFAULT '', saved TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, doc TEXT NOT NULL DEFAULT '', PRIMARY KEY (user, id)) WITHOUT ROWID",
  'CREATE TABLE IF NOT EXISTS progress (user TEXT PRIMARY KEY, data TEXT NOT NULL, saved TEXT NOT NULL)',
];
let ready; // the tables are checked once each time Cloudflare starts a copy of this program

class Refuse extends Error { constructor(status, message) { super(message); this.status = status; } }
const now = () => new Date().toISOString();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const digest = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const unbase = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const part = s => JSON.parse(new TextDecoder().decode(unbase(s)));

// Checks the signed note from Google that says who someone is.
async function whoIs(credential, env) {
  let head, body, signature, signed;
  try {
    const [h, b, s] = credential.split('.');
    head = part(h); body = part(b); signature = unbase(s); signed = new TextEncoder().encode(`${h}.${b}`);
  } catch { throw new Refuse(401, 'Google sign-in did not work. Please try again.'); }
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!res.ok) throw new Refuse(503, 'Google could not be reached. Please try again in a minute.');
  const jwk = (await res.json()).keys.find(k => k.kid === head.kid);
  const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const good = jwk && head.alg === 'RS256'
    && await crypto.subtle.verify(rsa, await crypto.subtle.importKey('jwk', jwk, rsa, false, ['verify']), signature, signed)
    && ['https://accounts.google.com', 'accounts.google.com'].includes(body.iss)
    && env.GOOGLE_CLIENT_ID && body.aud === env.GOOGLE_CLIENT_ID
    && body.exp * 1000 > Date.now() && body.email_verified === true && body.sub;
  if (!good) throw new Refuse(401, 'Google sign-in did not work. Please try again.');
  return { id: String(body.sub), email: String(body.email), name: String(body.name || body.email).slice(0, 200) };
}

async function signIn(req, env) {
  const user = await whoIs(String((await json(req, 10_000)).credential || ''), env);
  const key = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, email, name, created, seen) VALUES (?1, ?2, ?3, ?4, ?4) ON CONFLICT (id) DO UPDATE SET email = ?2, name = ?3, seen = ?4').bind(user.id, user.email, user.name, now()),
    env.DB.prepare('DELETE FROM logins WHERE user = ? AND ends < ?').bind(user.id, Date.now()),
    // Only a digest of the key is stored, so the database alone does not let anyone in.
    env.DB.prepare('INSERT INTO logins (key, user, ends) VALUES (?, ?, ?)').bind(await digest(key), user.id, Date.now() + DAYS * 864e5),
  ]);
  return { key, ...user };
}

async function text(req, most) {
  if (Number(req.headers.get('content-length')) > most * 4) throw new Refuse(413, 'This is too large to save.');
  const s = await req.text();
  if (s.length > most) throw new Refuse(413, 'This is too large to save.');
  return s;
}
async function json(req, most) {
  let v; const s = await text(req, most);
  try { v = JSON.parse(s); } catch { /* refused below */ }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Refuse(400, 'This is not in the right format.');
  return v;
}

// Progress only ever grows, so what the browser sends is added to what is stored.
const IDS = ['done', 'passoffs', 'diagrams'];
const listed = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x.length <= 60).slice(0, 1000);
const halves = v => Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {}).filter(([k, s]) => k.length <= 60 && s && typeof s === 'object' && Number.isInteger(s.stage)).slice(0, 1000);
const further = (a, b) => (a.attempt || 1) - (b.attempt || 1) || a.stage - b.stage;
export function merge(old, add) {
  const out = {};
  for (const k of IDS) out[k] = [...new Set([...listed(old[k]), ...listed(add[k])])].sort();
  const started = new Map(halves(old.started));
  for (const [k, s] of halves(add.started)) if (!started.has(k) || further(s, started.get(k)) >= 0) started.set(k, { stage: s.stage, attempt: s.attempt, order: s.order });
  for (const k of out.passoffs) started.delete(k);
  out.started = Object.fromEntries([...started].sort(([a], [b]) => a < b ? -1 : 1));
  return out;
}
async function saveProgress(req, env, user) {
  const add = await json(req, MOST_PROGRESS);
  const row = await env.DB.prepare('SELECT data FROM progress WHERE user = ?').bind(user).first();
  const all = merge(row ? JSON.parse(row.data) : {}, add), data = JSON.stringify(all);
  if (data.length > MOST_PROGRESS) throw new Refuse(413, 'This is too large to save.');
  if (data !== row?.data) await env.DB.prepare('INSERT INTO progress (user, data, saved) VALUES (?1, ?2, ?3) ON CONFLICT (user) DO UPDATE SET data = ?2, saved = ?3').bind(user, data, now()).run();
  return all;
}

async function diagram(req, env, user, id, rev) {
  if (req.method === 'GET') {
    const row = await env.DB.prepare('SELECT rev, doc FROM diagrams WHERE user = ? AND id = ? AND deleted = 0').bind(user, id).first();
    if (!row) throw new Refuse(404, 'This diagram is not in your account.');
    return { rev: row.rev, doc: JSON.parse(row.doc) };
  }
  if (!Number.isInteger(rev) || rev < 0) throw new Refuse(400, 'This is not in the right format.');
  let doc = '', title = '', gone = 1;
  if (req.method === 'PUT') {
    const d = await json(req, MOST_DIAGRAM);
    if (d.format !== 'vapor' || d.id !== id) throw new Refuse(400, 'This is not a VAPOR diagram.');
    doc = JSON.stringify(d); title = String(d.title || '').slice(0, 200); gone = 0;
    const { size } = await env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS size FROM diagrams WHERE user = ? AND id <> ?').bind(user, id).first();
    if (size + doc.length > MOST_TOTAL) throw new Refuse(413, 'Your account is full. Delete some diagrams to make room.');
  }
  const done = await (rev
    ? env.DB.prepare('UPDATE diagrams SET rev = rev + 1, deleted = ?, title = ?, saved = ?, size = ?, doc = ? WHERE user = ? AND id = ? AND rev = ?').bind(gone, title, now(), doc.length, doc, user, id, rev)
    : env.DB.prepare('INSERT OR IGNORE INTO diagrams (rev, deleted, title, saved, size, doc, user, id) VALUES (1, ?, ?, ?, ?, ?, ?, ?)').bind(gone, title, now(), doc.length, doc, user, id)
  ).run();
  if (!done.meta.changes) throw new Refuse(409, 'This diagram was changed on another computer.');
  return { rev: rev + 1 };
}

async function answer(req, env) {
  const { pathname, searchParams } = new URL(req.url), is = (method, path) => req.method === method && pathname === path;
  if (is('GET', '/')) return { ok: true, about: 'Login and storage for VAPOR and 101 Attack Patterns', googleClientId: Boolean(env.GOOGLE_CLIENT_ID) };
  if (is('POST', '/login')) return signIn(req, env);

  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  const login = /^[0-9a-f]{64}$/.test(key) && await env.DB.prepare('SELECT key, user FROM logins WHERE key = ? AND ends > ?').bind(await digest(key), Date.now()).first();
  if (!login) throw new Refuse(401, 'Please sign in again.');
  if (is('POST', '/logout')) { await env.DB.prepare('DELETE FROM logins WHERE key = ?').bind(login.key).run(); return { ok: true }; }
  if (is('POST', '/progress')) return saveProgress(req, env, login.user);
  if (is('GET', '/diagrams')) return { diagrams: (await env.DB.prepare('SELECT id, rev, deleted FROM diagrams WHERE user = ?').bind(login.user).all()).results };
  const id = /^\/diagrams\/([0-9A-Z]{4}-[0-9A-Z]{4})$/.exec(pathname)?.[1];
  if (id && ['GET', 'PUT', 'DELETE'].includes(req.method)) return diagram(req, env, login.user, id, Number(searchParams.get('rev') ?? NaN));
  throw new Refuse(404, 'There is nothing at this address.');
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin'), ours = env.SITES.split(/[\s,]+/).includes(origin);
    const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin', ...(ours && { 'access-control-allow-origin': origin }) };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
    try {
      await (ready ||= env.DB.batch(TABLES.map(t => env.DB.prepare(t))).catch(e => { ready = null; throw e; }));
      return new Response(JSON.stringify(await answer(req, env)), { headers });
    } catch (e) {
      if (!(e instanceof Refuse)) console.error(e);
      return new Response(JSON.stringify({ error: e instanceof Refuse ? e.message : 'Something went wrong. Please try again in a minute.' }), { status: e.status || 500, headers });
    }
  },
};
