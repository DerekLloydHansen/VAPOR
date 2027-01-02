// The login that VAPOR and 101 Attack Patterns share. Both sites load this file.
// Everything is still saved in the browser first, and all of it works without a login. For someone who is signed in, this keeps the browser and their account the same.
window.Account = (() => {
  // The login stays hidden until both of these are filled in. server/README.md says where they come from.
  const SERVER = 'https://student-accounts.shakmatt.workers.dev'; // the address of the Cloudflare Worker, such as https://student-accounts.example.workers.dev
  const GOOGLE = '227794877536-qjqdbn3chihe5hb3eh82r0iont9loor9.apps.googleusercontent.com'; // the Google client ID, which ends in .apps.googleusercontent.com

  const get = (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const del = k => { try { localStorage.removeItem(k); } catch { /* storage is blocked */ } };
  const on = Boolean(SERVER && GOOGLE);
  const me = () => on ? get('account') : null; // { id, name, email, key }. The key is empty when the login has run out.
  const signedIn = () => Boolean(me()?.key);
  const DOC = 'vapor:doc:', PARTS = { done: 'apl_done', passoffs: 'apl_passoffs', diagrams: 'apl_diagrams' }, STARTED = 'apl_po_state';
  let first = me()?.id; // whose work this window is showing
  const api = { on, signedIn, changed, sync, note, leaving: false, flush() {} }; // the editor puts its own save function in "flush"
  let trouble = '', button, box;

  // ---------- What is in this browser ----------
  const docs = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(DOC)).map(k => k.slice(DOC.length)); } catch { return []; } };
  const read = id => { const d = get(DOC + id); return d && typeof d === 'object' ? d : null; };
  const untouched = d => !d.edits && get('vapor:copies', []).includes(d.id); // an example that nobody has changed
  const progress = () => ({ ...Object.fromEntries(Object.entries(PARTS).map(([k, at]) => [k, get(at, [])])), started: get(STARTED, {}) });
  // "account:synced" remembers what the account already has: { progress, docs: { id: { rev, at, no } } }.
  // "at" is when the saved version was last changed, and "no" marks a version that the account refused.
  const synced = () => { const s = get('account:synced', {}) || {}; return { progress: s.progress || '', docs: s.docs || {} }; };
  const remember = (id, entry) => { const s = synced(); if (entry) s.docs[id] = entry; else delete s.docs[id]; set('account:synced', s); };
  function unsaved() {
    const s = synced(), here = docs();
    return here.some(id => { const d = read(id); return d && !untouched(d) && d.modified !== s.docs[id]?.at; })
      || Object.keys(s.docs).some(id => s.docs[id].rev && !here.includes(id))
      || ![JSON.stringify(progress()), ''].includes(s.progress) || (!s.progress && Object.values(progress()).some(x => Object.keys(x || {}).length));
  }
  function wipe() {
    docs().forEach(id => del(DOC + id));
    ['vapor:last', 'vapor:copies', 'vapor:links', 'vapor:clip', 'account:synced', STARTED, ...Object.values(PARTS)].forEach(del);
    set('vapor:tabs', []);
    try { sessionStorage.removeItem('vapor:steps'); } catch { /* storage is blocked */ }
  }
  const reload = () => { api.leaving = true; location.reload(); };

  // ---------- Talking to the account ----------
  async function call(method, path, body, key = me()?.key) {
    const sent = body && JSON.stringify(body);
    let res;
    try { res = await fetch(SERVER.replace(/\/+$/, '') + path, { method, body: sent, keepalive: Boolean(sent && sent.length < 15000), headers: { ...(key && { authorization: 'Bearer ' + key }), ...(sent && { 'content-type': 'application/json' }) } }); }
    catch { throw Object.assign(new Error('Your account could not be reached.'), { status: 0 }); }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error || 'Your account could not be reached.'), { status: res.status });
    return out;
  }
  const alone = fn => navigator.locks ? navigator.locks.request('account', fn) : fn(); // one window at a time

  let running = null, again = false, whole = true, timer, last = 0;
  function changed() { if (!signedIn()) return; clearTimeout(timer); timer = setTimeout(() => sync(false), 4000); tell(); }
  // "all" also looks for changes from other computers. Without it, only what changed here is sent.
  function sync(all = true) {
    clearTimeout(timer);
    if (!signedIn()) return Promise.resolve(false);
    whole ||= all;
    if (running) { again = true; return running; }
    running = (async () => {
      let tries = 0;
      try { do { again = false; await alone(pass); } while (again && ++tries < 5); trouble = ''; return true; }
      catch (e) {
        whole = true;
        if (e.status === 401 && me()) set('account', { ...me(), key: '' });
        trouble = e.message; return false;
      } finally { running = null; tell(); }
    })();
    tell();
    return running;
  }
  async function pass() {
    const key = me()?.key, full = whole, news = { docs: 0, copies: 0, progress: false };
    if (!key) return;
    const check = () => { if (me()?.key !== key) throw new Error('You signed out.'); api.flush(); };
    whole = false; check();
    try {
      const sent = progress(), told = JSON.stringify(sent);
      if (full || told !== synced().progress) {
        const all = await call('POST', '/progress', sent, key); check();
        const same = JSON.stringify(progress()) === told; // false when the page saved more in the meantime
        news.progress = keepProgress(all);
        set('account:synced', { ...synced(), progress: same ? JSON.stringify(progress()) : told });
      }

      const there = new Map(full ? (await call('GET', '/diagrams', null, key)).diagrams.map(d => [d.id, d]) : Object.entries(synced().docs).filter(([, s]) => s.rev).map(([id, s]) => [id, { rev: s.rev }]));
      if (full) { check(); last = Date.now(); for (const [id, s] of Object.entries(synced().docs)) if (s.rev && !there.has(id)) remember(id); }
      for (const id of new Set([...docs(), ...Object.keys(synced().docs), ...there.keys()])) {
        check();
        const d = read(id), s = synced().docs[id], t = there.get(id), other = Boolean(t && t.rev !== (s?.rev || 0));
        const fetchIt = async () => { const got = await call('GET', '/diagrams/' + id, null, key); check(); return got; };
        if (d && d.modified !== s?.at) { // changed here
          if (untouched(d) || s?.no === d.modified) continue;
          if (other && !t.deleted) { // and on another computer too, so keep both
            const got = await fetchIt();
            if (got.doc.modified === d.modified) { remember(id, { rev: got.rev, at: d.modified }); continue; }
            keepCopy(got.doc); news.copies++; again = true; t.rev = got.rev;
          }
          try { const got = await call('PUT', `/diagrams/${id}?rev=${t?.rev || 0}`, d, key); check(); remember(id, { rev: got.rev, at: d.modified }); }
          catch (e) {
            if (e.status === 409) whole = again = true;
            else if (e.status === 413 || e.status === 400) { remember(id, { rev: t?.rev || 0, at: s?.at || '', no: d.modified, why: e.message }); }
            else throw e;
          }
        } else if (other && t.deleted) { // deleted on another computer
          if (d) { del(DOC + id); tabs(list => list.filter(x => x.id !== id)); news.docs++; }
          remember(id);
        } else if (other) { // new or changed on another computer, which also wins over deleting it here
          const got = await fetchIt();
          if (read(id)?.modified !== d?.modified) { whole = again = true; continue; } // it changed here in the meantime
          keep(got.doc, got.rev); news.docs++;
        } else if (!d && s) { // deleted here
          if (s.rev) try { await call('DELETE', `/diagrams/${id}?rev=${s.rev}`, null, key); check(); } catch (e) { if (e.status !== 409) throw e; whole = again = true; continue; }
          remember(id);
        }
      }
    } finally { if (news.docs || news.copies || news.progress) dispatchEvent(new CustomEvent('account', { detail: news })); }
  }
  const tabs = fn => { const list = get('vapor:tabs'); if (Array.isArray(list)) set('vapor:tabs', fn(list)); };
  function store(d) { if (!set(DOC + d.id, d)) throw new Error('This browser has no room for your diagrams.'); }
  function keep(d, rev) { store(d); remember(d.id, { rev, at: d.modified }); tabs(list => list.map(x => x.id === d.id ? { ...x, title: d.title } : x)); }
  function keepCopy(d) {
    const abc = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', four = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => abc[b % 32]).join('');
    const copy = { ...d, id: four() + '-' + four(), parent: d.id, edits: Math.max(1, d.edits || 0), title: `${d.title || 'Untitled diagram'} (from another computer)`.slice(0, 200) };
    store(copy); tabs(list => [...list, { id: copy.id, title: copy.title }]);
  }
  function keepProgress(all) {
    let news = false;
    const put = (at, v) => { if (JSON.stringify(v) !== JSON.stringify(get(at))) { set(at, v); news = true; } };
    for (const [k, at] of Object.entries(PARTS)) { const here = get(at, []), more = (all[k] || []).filter(x => !here.includes(x)); if (more.length) put(at, [...here, ...more]); }
    const passed = get(PARTS.passoffs, []), here = get(STARTED, {}), both = Object.fromEntries(Object.entries({ ...all.started, ...here }).filter(([k]) => !passed.includes(k)));
    if (Object.keys(both).length || Object.keys(here).length) put(STARTED, both);
    return news;
  }

  // ---------- What the person sees ----------
  function note() {
    if (!me()) return '';
    if (!signedIn()) return 'Saved in this browser. Sign in again to save to your account.';
    const no = Object.entries(synced().docs).find(([id, s]) => s.no && read(id)?.modified === s.no);
    if (no) return `"${read(no[0]).title || 'Untitled diagram'}" is only saved in this browser. ${no[1].why}`;
    if (trouble) return 'Saved in this browser. ' + trouble;
    return running || unsaved() ? 'Saving...' : 'Saved to your account';
  }
  function tell() {
    first ??= me()?.id;
    if (!button) return;
    const u = me();
    button.textContent = u?.key ? u.name.split(' ')[0] : u ? 'Sign in again' : 'Sign in';
    button.title = u ? `${u.email}. ${note()}` : 'Keep your work in an account';
    const line = document.getElementById('account-note'); if (line) line.textContent = note();
    dispatchEvent(new Event('account-note'));
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function show(html) { box.innerHTML = `<button type="button" class="account-x" aria-label="Close">&times;</button>${html}<p id="account-err" role="alert"></p>`; box.querySelector('.account-x').onclick = () => box.close(); if (!box.open) box.showModal(); }
  const fail = m => { const p = document.getElementById('account-err'); if (p) p.textContent = m; };

  function open() {
    if (signedIn()) {
      const u = me();
      show(`<h2>${esc(u.name)}</h2><p>${esc(u.email)}</p><p id="account-note" role="status">${esc(note())}</p>
        <p>Your VAPOR diagrams and 101 Attack Patterns progress are in this account. Sign in on any computer to get them.</p>
        <p class="account-row"><button type="button" id="account-out">Sign out</button></p><p class="account-small">Signing out removes your work from this browser. It stays in your account.</p>`);
      document.getElementById('account-out').onclick = signOut;
      sync();
      return;
    }
    show(`<h2>Sign in</h2><p>Use your Google account to get your VAPOR diagrams and your 101 Attack Patterns progress on any computer. One login works for both sites.</p>
      <div id="account-google">Loading...</div>
      <p class="account-small">Work that is already in this browser is added to your account. The account holds your name, email address, diagrams and progress.</p>`);
    google().then(g => {
      const spot = document.getElementById('account-google'); if (!spot) return;
      spot.textContent = '';
      g.renderButton(spot, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with' });
    }, () => { const spot = document.getElementById('account-google'); if (spot) spot.textContent = ''; fail('Google sign-in could not be loaded. Check your connection, or turn off a blocker for this page, and try again.'); });
  }
  let loading;
  const google = () => loading ||= new Promise((yes, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => { try { window.google.accounts.id.initialize({ client_id: GOOGLE, callback: r => signIn(r.credential), ux_mode: 'popup' }); yes(window.google.accounts.id); } catch (e) { no(e); } };
    s.onerror = () => { loading = null; s.remove(); no(new Error()); };
    document.head.append(s);
  });

  async function signIn(credential) {
    fail('');
    let user; try { user = await call('POST', '/login', { credential }, ''); } catch (e) { fail(e.message); return; }
    const before = me();
    api.flush();
    if (before && before.id !== user.id) { // someone else's login ran out here, and their work is still in this browser
      if (unsaved() && !await ask(`<h2>Work from another account</h2><p>This browser has work from ${esc(before.email)} that is not in that account yet. If you continue, it is deleted from this browser.</p>`, 'Delete it and continue')) { call('POST', '/logout', null, user.key).catch(() => {}); return; }
      await alone(() => { wipe(); set('account', user); });
      reload(); return;
    }
    if (!set('account', user)) { fail('This browser does not allow websites to store anything, so the login cannot be kept.'); return; }
    trouble = ''; box.close();
    await sync();
  }
  const ask = (html, yes) => new Promise(done => {
    show(`${html}<p class="account-row"><button type="button" id="account-yes">${yes}</button><button type="button" id="account-no">Cancel</button></p>`);
    const end = v => { box.onclose = null; box.close(); done(v); };
    document.getElementById('account-yes').onclick = () => end(true); document.getElementById('account-no').onclick = () => end(false); box.onclose = () => end(false);
  });
  async function signOut() {
    const out = document.getElementById('account-out'); out.disabled = true; out.textContent = 'Saving your work...';
    await sync();
    if (unsaved() && !await ask(`<h2>Not everything is saved</h2><p>${esc(note())}</p><p>If you sign out now, the work that is not in your account is deleted.</p>`, 'Sign out anyway')) return;
    await alone(async () => { api.leaving = true; const key = me()?.key; if (key) await call('POST', '/logout', null, key).catch(() => {}); wipe(); del('account'); });
    reload();
  }

  // ---------- Start ----------
  if (!on) return api;
  const style = document.createElement('style');
  style.textContent = `#account-b{flex:none;margin-left:auto;font:inherit;font-size:14px;font-weight:600;color:inherit;background:transparent;border:1px solid color-mix(in srgb,currentColor 45%,transparent);border-radius:8px;padding:6px 12px;cursor:pointer;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#account-b:hover{background:color-mix(in srgb,currentColor 12%,transparent)}
#account-d{width:min(430px,calc(100vw - 32px));margin:auto;padding:22px 24px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:14px;background:var(--surface,var(--bg,Canvas));color:var(--fg,var(--ink,CanvasText));font-size:15px;line-height:1.5}
#account-d::backdrop{background:#0007}#account-d h2{margin:0 36px 8px 0;font-size:20px}#account-d p{margin:10px 0}#account-d .account-small{font-size:13.5px;opacity:.8}#account-d #account-err{color:light-dark(#b3131b,#ff8d8d);margin:0}
#account-d button{font:inherit;font-weight:600;color:inherit;background:transparent;border:1px solid color-mix(in srgb,currentColor 40%,transparent);border-radius:8px;padding:8px 14px;cursor:pointer}#account-d .account-row{display:flex;gap:8px;flex-wrap:wrap}
#account-d .account-x{float:right;border:0;font-size:22px;line-height:1;padding:4px 8px;margin:-4px -8px 0 0}#account-google{min-height:44px;margin:16px 0;color-scheme:light}`;
  document.head.append(style);
  button = document.createElement('button'); button.type = 'button'; button.id = 'account-b'; button.onclick = open;
  box = document.createElement('dialog'); box.id = 'account-d'; box.setAttribute('aria-label', 'Your account');
  for (const k of ['keydown', 'paste', 'copy', 'cut']) box.addEventListener(k, e => e.stopPropagation()); // these are shortcuts on both sites
  (document.getElementById('account') || document.querySelector('header')).append(button); document.body.append(box);
  tell();
  // Another window signed in or out.
  addEventListener('storage', e => { if (e.key === 'account') { if (first && me()?.id !== first) reload(); else tell(); } else if (e.key === 'account:synced') tell(); });
  addEventListener('pageshow', e => { if (e.persisted && first && me()?.id !== first) reload(); });
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { api.flush(); if (signedIn() && unsaved()) sync(false); } else if (Date.now() - last > 60000) sync(); });
  addEventListener('load', () => sync());
  return api;
})();
