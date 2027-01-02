// The editor: canvas, icon library, panels and dialogs.
{
  const V = VAPOR, esc = V.esc, $ = id => document.getElementById(id);
  const svg = $('canvas'), pane = $('pane');
  const COLORS = [['', 'Black', '#111111'], ['#c4161c', 'Red', '#c4161c'], ['#b45309', 'Orange', '#b45309'], ['#1d4ed8', 'Blue', '#1d4ed8'], ['#15803d', 'Green', '#15803d'], ['#7e22ce', 'Purple', '#7e22ce'], ['#6b7280', 'Grey', '#6b7280']];
  let doc, G, sel = new Set(), view = { x: 0, y: 0, k: 1 }, undo = [], redo = [], tab = 'write', lastKey = '', link = null, hover = null, picking = null, pop = null, replacing = null, drop = null, drag = null, temp = '', guides = '';

  // ---------- Finding and changing parts ----------
  const find = id => {
    for (const n of doc.nodes) { if (n.id === id) return { kind: 'node', o: n }; for (const a of n.ann) if (a.id === id) return { kind: 'ann', o: a, host: n }; }
    for (const e of doc.edges) if (e.id === id) return { kind: 'edge', o: e };
    for (const c of doc.containers) if (c.id === id) return { kind: 'box', o: c };
    for (const t of doc.texts) if (t.id === id) return { kind: 'text', o: t };
    for (const s of doc.steps) for (const m of s.marks) if (m.id === id) return { kind: 'mark', o: m, step: s };
    return null;
  };
  const only = () => sel.size === 1 ? find([...sel][0]) : null;
  const snap = () => JSON.stringify(doc);
  // Every change goes through here. Changes that share a key, such as typing in one field, undo together.
  function change(fn, key = '') {
    if (!key || key !== lastKey) { undo.push(snap()); if (undo.length > 150) undo.shift(); redo = []; }
    lastKey = key;
    fn(); touched();
  }
  function touched() { doc.edits++; doc.modified = new Date().toISOString(); V.prune(doc); persist(); draw(); }
  let timer, unsaved = false;
  const blank = () => !doc.nodes.length && !doc.containers.length && !doc.texts.length && !doc.title && !doc.edits && !V.store.get('doc:' + doc.id, null); // a new diagram that nobody has touched
  function persist() { unsaved = true; clearTimeout(timer); timer = setTimeout(saveNow, 300); drawTabs(); }
  const savedNote = () => Account.note() || 'Saved in this browser';
  function saveNow() {
    clearTimeout(timer);
    if (!unsaved || Account.leaving) return;
    if (blank()) { $('saved').textContent = ''; return; }
    const ok = V.store.set('doc:' + doc.id, doc); unsaved = !ok;
    V.store.set('last', doc.id);
    if (ok) Account.changed();
    $('saved').textContent = ok ? savedNote() : 'Not saved: browser storage is full or blocked. Use Export to keep a copy.';
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(snap()); const keep = { edits: doc.edits, browsers: doc.browsers };
    doc = Object.assign(JSON.parse(from.pop()), keep); lastKey = ''; sel = new Set([...sel].filter(find));
    touched(); showPane();
  }
  function load(d, { fit = true, stay = false } = {}) {
    if (doc) {
      saveNow();
      if (!blank()) left.set(doc.id, { at: doc.modified, undo, redo, view: { ...view }, copy: unsaved ? snap() : null });
    }
    const was = left.get(d.id), same = was && was.at === d.modified; left.delete(d.id);
    doc = d; sel.clear(); undo = same ? was.undo : []; redo = same ? was.redo : []; lastKey = ''; setLink(null); picking = null; pop = null; replacing = null; hint('');
    if (JSON.stringify(V.store.get('doc:' + doc.id, null)) === snap()) { V.store.set('last', doc.id); $('saved').textContent = savedNote(); drawTabs(); } else persist();
    draw(); if (same && stay) { view = was.view; G = V.layout(doc); draw(); } else if (fit) fitView();
    if (!stay || tab === 'pick') tab = 'write';
    showPane();
  }

  // ---------- Diagram tabs ----------
  // A diagram is in one place: in a tab, under "Saved for later" in the Open window, or deleted.
  // "opened" lists the tabs. All windows of this browser share it, so it is read again before each change. A new diagram that nobody has touched gets a tab but is not stored.
  // "left" remembers the undo steps and the view of a diagram while another one is showing, and a copy if the browser could not save it.
  const left = new Map(), tabRow = $('opened');
  let opened = [], tabHtml = '', stuck = false; // stuck: the browser did not store the list, so this window keeps its own
  const readTabs = () => { if (!stuck) opened = V.store.get('tabs', opened); };
  const writeTabs = () => { stuck = !V.store.set('tabs', opened); };
  const nameOf = x => x.title || 'Untitled diagram';
  const stored = id => { try { return V.clean(V.store.get('doc:' + id, null)); } catch { return null; } };
  const recall = id => { const copy = left.get(id)?.copy; return copy ? V.clean(JSON.parse(copy)) : stored(id); };
  function drawTabs() {
    readTabs();
    const untouched = blank();
    if (!untouched) {
      const mine = opened.find(x => x.id === doc.id);
      if (!mine || mine.title !== doc.title) { if (mine) mine.title = doc.title; else opened.push({ id: doc.id, title: doc.title }); writeTabs(); }
    }
    const shown = untouched ? [...opened, { id: doc.id, title: '' }] : opened, only = untouched && shown.length === 1;
    const html = shown.map(x => { const t = esc(nameOf(x)), on = x.id === doc.id; return `<div${on ? ' class="on"' : ''}><button type="button" data-tab="${esc(x.id)}" title="${t}"${on ? ' aria-current="page"' : ''}>${t}</button>${only ? '' : `<button type="button" data-shut="${esc(x.id)}" aria-label="Close ${t}" title="Close this tab"><svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>`}</div>`; }).join('');
    if (html === tabHtml) return;
    const focused = tabRow.contains(document.activeElement);
    tabHtml = tabRow.innerHTML = html;
    const on = tabRow.querySelector('.on'); on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (focused) on.firstChild.focus();
  }
  function showTab(id) {
    if (id === doc.id) return;
    const d = recall(id);
    if (d) load(d, { stay: true }); else leaveTab(id);
  }
  // Takes a tab away and shows the one beside it, or a new diagram after the last one.
  function leaveTab(id, erase) {
    if (id === doc.id && !erase) saveNow();
    readTabs();
    const i = Math.max(0, opened.findIndex(x => x.id === id));
    opened = opened.filter(x => x.id !== id); writeTabs(); left.delete(id);
    if (erase) { V.store.del('doc:' + id); Account.changed(); }
    if (id !== doc.id) { drawTabs(); return; }
    clearTimeout(timer); unsaved = false; doc = null;
    for (const x of [...opened.slice(i), ...opened.slice(0, i).reverse()]) { const d = recall(x.id); if (d) { load(d, { stay: true }); return; } }
    load(V.newDoc());
  }
  // Examples and linked diagrams can be opened again at any time, so closing one that nobody changed needs no question.
  const isCopy = d => !d.edits && V.store.get('copies', []).includes(d.id);
  const asCopy = d => { V.store.set('copies', [...V.store.get('copies', []).filter(x => x !== d.id), d.id].slice(-300)); return d; };
  const nothingIn = d => !d.nodes.length && !d.containers.length && !d.texts.length && ![d.title, d.objective, d.description, d.attackType, ...d.steps.map(x => x.text)].some(x => x.trim());
  function closeTab(id) {
    if (id === doc.id) saveNow();
    const d = id === doc.id ? doc : recall(id);
    if (!d || nothingIn(d)) { leaveTab(id, true); return; }
    if (isCopy(d)) { leaveTab(id, true); hint('Closed. You had not changed it, so there was nothing to save.'); return; }
    const name = nameOf(d), safe = id === doc.id ? !unsaved : !left.get(id)?.copy;
    dialog(`Close "${esc(name)}"?`, `<p>${safe ? 'If you save it for later, you can find it under Open. Deleting cannot be undone.' : 'This browser could not save this diagram, because its storage is full or blocked. Export it first if you want to keep it.'}</p>
      <div class="row"><button type="button" class="primary" id="t-keep">${safe ? 'Save for later' : 'Export'}</button><button type="button" class="line danger" id="t-erase">Delete permanently</button></div>`, 'Cancel');
    $('t-keep').onclick = () => { dlg.close(); if (safe) { leaveTab(id); hint('Saved for later. You can find it under Open.'); } else { showTab(id); exportDialog(); } };
    $('t-erase').onclick = () => { dlg.close(); leaveTab(id, true); hint(`"${name}" is deleted.`); };
    $('t-keep').focus();
  }
  tabRow.addEventListener('click', e => { const b = e.target.closest('button'); if (b?.dataset.tab) showTab(b.dataset.tab); else if (b) closeTab(b.dataset.shut); });
  tabRow.addEventListener('auxclick', e => { const b = e.target.closest('div')?.querySelector('[data-shut]'); if (b && e.button === 1) { e.preventDefault(); closeTab(b.dataset.shut); } });
  tabRow.addEventListener('wheel', e => { if (!e.deltaX) tabRow.scrollLeft += e.deltaY; }, { passive: true });
  // Follows what another window did: a tab that was closed or deleted there goes away here too, and a diagram that was changed there is shown as it is now.
  function catchUp() {
    if (stuck || unsaved || blank()) { drawTabs(); return; }
    readTabs();
    const now = opened.some(x => x.id === doc.id) && stored(doc.id);
    if (!now) leaveTab(doc.id);
    else if (now.modified !== doc.modified) { doc = now; undo = []; redo = []; lastKey = ''; sel = new Set([...sel].filter(find)); drawTabs(); draw(); showPane(); }
    else drawTabs();
  }
  addEventListener('storage', e => { if (e.key === 'vapor:tabs' || e.key === 'vapor:doc:' + doc.id) catchUp(); });
  addEventListener('pageshow', e => { if (e.persisted) catchUp(); });
  // The login in account.js brings in work from other computers and keeps the note in the header up to date.
  Account.flush = saveNow;
  addEventListener('account-note', () => { if (!unsaved && !blank()) $('saved').textContent = savedNote(); });
  addEventListener('account', e => {
    catchUp();
    const { docs, copies } = e.detail;
    if (copies) hint('A diagram was changed on two computers. The version from the other computer is in its own tab.');
    else if (docs && !dlg.open) hint('Your account has new or changed diagrams. The ones without a tab are under Open.');
  });

  const uniqueStep = on => { const s = { id: V.uid(), text: '', marks: [{ id: V.uid(), on }] }; doc.steps.push(s); return s; };
  const newNode = (icon, x, y, extra = {}) => { const n = { id: V.uid(), icon, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, size: 64, label: '', text: '', color: '', ann: [], ...extra }; doc.nodes.push(n); return n; };
  function attach(icon, n) {
    if (n.ann.length >= 3) { hint('An object can have at most three annotations. Remove one first.'); return null; }
    let id;
    change(() => { const a = { id: V.uid(), icon, size: icon === 'cia-triangle' ? 34 : 28, text: '', color: '' }; if (n.on) a.size = icon === 'cia-triangle' ? 30 : 24; n.ann.push(a); id = a.id; });
    return id;
  }
  function removeSelected() {
    if (!sel.size) return;
    change(() => {
      doc.nodes = doc.nodes.filter(n => !sel.has(n.id)); doc.nodes.forEach(n => { n.ann = n.ann.filter(a => !sel.has(a.id)); });
      doc.edges = doc.edges.filter(e => !sel.has(e.id)); doc.containers = doc.containers.filter(c => !sel.has(c.id)); doc.texts = doc.texts.filter(t => !sel.has(t.id));
      doc.steps.forEach(s => { s.marks = s.marks.filter(m => !sel.has(m.id)); });
      V.prune(doc); doc.steps = doc.steps.filter(s => s.marks.length || s.text.trim());
      sel.clear();
    });
    showPane();
  }
  function copySelected() {
    const nodes = doc.nodes.filter(n => sel.has(n.id) && !n.on), ids = new Set(nodes.map(n => n.id));
    const edges = doc.edges.filter(e => ids.has(e.from) && ids.has(e.to)), eids = new Set(edges.map(e => e.id));
    const all = [...nodes, ...doc.nodes.filter(n => n.on && eids.has(n.on))];
    const boxes = doc.containers.filter(c => sel.has(c.id)), texts = doc.texts.filter(t => sel.has(t.id));
    if (!all.length && !boxes.length && !texts.length) return null;
    const icons = Object.fromEntries(Object.entries(doc.icons).filter(([k]) => all.some(n => n.icon === k || n.ann.some(a => a.icon === k))));
    return JSON.parse(JSON.stringify({ nodes: all, edges, containers: boxes, texts, icons }));
  }
  function paste(clip) {
    if (!clip) return;
    let d;
    try { d = V.refresh(V.clean({ format: 'vapor', ...clip })); } catch { return; }
    change(() => {
      Object.assign(doc.icons, d.icons);
      d.nodes.forEach(n => { if (!n.on) { n.x += 40; n.y += 40; } }); [...d.containers, ...d.texts].forEach(c => { c.x += 40; c.y += 40; });
      doc.nodes.push(...d.nodes); doc.edges.push(...d.edges); doc.containers.push(...d.containers); doc.texts.push(...d.texts); d.edges.forEach(e => uniqueStep(e.id));
      sel = new Set([...d.nodes.filter(n => !n.on), ...d.containers, ...d.texts].map(x => x.id));
    });
    showPane();
  }

  // ---------- Drawing ----------
  let frame = 0;
  function draw() { if (!frame) frame = requestAnimationFrame(paint); }
  function paint() {
    cancelAnimationFrame(frame); frame = 0;
    G = V.layout(doc);
    svg.innerHTML = `<g transform="translate(${view.x} ${view.y}) scale(${view.k})">${V.scene(doc, G)}${overlay()}${temp}${guides}</g>`;
    $('b-undo').disabled = !undo.length; $('b-redo').disabled = !redo.length;
    if (drag?.off) for (const id of leaving(drag)) svg.querySelector(`[data-id="${CSS.escape(id)}"]`)?.setAttribute('opacity', '.25');
    placePop(); placeEditor();
    clearTimeout(paint.t); paint.t = setTimeout(feedback, 120);
  }
  const SEL = '#1d2bd8';
  const bounds = f => {
    if (f.kind === 'node') return G.boxes[f.o.id][0];
    if (f.kind === 'ann') { const p = G.ann[f.o.id]; return { x: p.x - f.o.size / 2, y: p.y - f.o.size / 2, w: f.o.size, h: f.o.size }; }
    if (f.kind === 'mark') { const p = G.marks[f.o.id]; return { x: p.x - 11, y: p.y - 10, w: 22, h: 20 }; }
    if (f.kind === 'text') return G.texts[f.o.id];
    return f.o;
  };
  const dot = (h, x, y, r = 6) => `<circle data-h="${h}" cx="${x}" cy="${y}" r="${r / view.k}" fill="#fff" stroke="${SEL}" stroke-width="${2 / view.k}" style="cursor:crosshair"/>`;
  // Round arrow buttons around an object. Drag one, or click it, to start an arrow.
  function starters(n, faint) {
    const B = G.boxes[n.id], b = B[0], r = 11 / view.k, gap = 18 / view.k;
    const x0 = Math.min(...B.map(q => q.x)) - gap, x1 = Math.max(...B.map(q => q.x + q.w)) + gap, y0 = Math.min(...B.map(q => q.y)) - gap, y1 = Math.max(...B.map(q => q.y + q.h)) + gap;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    return [[cx, y0, -90], [x1, cy, 0], [cx, y1, 90], [x0, cy, 180]].map(([x, y, a]) => `<g data-h="connect" data-from="${esc(n.id)}" transform="translate(${x} ${y}) rotate(${a}) scale(${r / 11})" style="cursor:crosshair" ${faint ? 'opacity=".55"' : ''}><title>Drag to another object to draw an arrow</title><circle r="15" fill="#fff" fill-opacity="0"/><circle r="11" fill="${SEL}"/><path d="M-5 0H4M0-4.5L4.5 0L0 4.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('');
  }
  const corner = (x, y, c, h = 'scale') => { const s = 10 / view.k; return `<rect data-h="${h}" x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" fill="#fff" stroke="${SEL}" stroke-width="${2 / view.k}" style="cursor:${c}"/>`; };
  // Containers have a handle on every side and corner, named after the compass.
  const boxHandles = b => [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5], ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]].map(([k, x, y]) => corner(b.x + b.w * x, b.y + b.h * y, { n: 'ns', s: 'ns', e: 'ew', w: 'ew', nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw' }[k] + '-resize', 'box-' + k)).join('');
  const ring = (id, extra) => { const b = G.boxes[id][0]; return `<rect x="${b.x - 8}" y="${b.y - 8}" width="${b.w + 16}" height="${b.h + 16}" rx="8" fill="none" stroke="${SEL}" pointer-events="none" ${extra}/>`; };
  function overlay() {
    let o = '';
    if (link || picking) for (const n of doc.nodes) if (picking ? canHost(n) : !n.on) o += ring(n.id, 'stroke-width="1.5" stroke-dasharray="4 4" stroke-opacity=".6"');
    if (picking) for (const e of doc.edges) if (canCarry(e)) o += `<polyline points="${G.edges[e.id].pts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${SEL}" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="4 4" transform="translate(0 5)" pointer-events="none"/>`;
    if (hover && !link && !picking && !drag && !sel.has(hover) && find(hover)) o += starters(find(hover).o, true);
    for (const id of sel) {
      const f = find(id); if (!f) continue;
      if (f.kind === 'edge') {
        o += `<polyline points="${G.edges[id].pts.filter((_, i, a) => i % 4 === 0 || i === a.length - 1).map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${SEL}" stroke-opacity=".28" stroke-width="9" stroke-linecap="round" pointer-events="none"/>`;
        if (sel.size === 1) { const g = G.edges[id], a = g.pts[0], b = g.pts.at(-1), m = g.at(.5); if (f.o.from !== f.o.to) o += dot('from', a.x, a.y) + dot('to', b.x, b.y) + dot('bend', m.x, m.y); }
      } else {
        const b = bounds(f);
        o += `<rect x="${b.x - 4}" y="${b.y - 4}" width="${b.w + 8}" height="${b.h + 8}" fill="none" stroke="${SEL}" stroke-width="${1.6 / view.k}" pointer-events="none"/>`;
        if (sel.size === 1 && (f.kind === 'node' || f.kind === 'ann') && !link && !picking) {
          const x0 = b.x - 4, y0 = b.y - 4, x1 = b.x + b.w + 4, y1 = b.y + b.h + 4;
          o += corner(x0, y0, 'nwse-resize') + corner(x1, y0, 'nesw-resize') + corner(x0, y1, 'nesw-resize') + corner(x1, y1, 'nwse-resize');
          if (f.kind === 'node' && !f.o.on && !(drag && drag.moved)) o += starters(f.o);
        }
        if (sel.size === 1 && f.kind === 'text') o += dot('size', b.x + b.w, b.y + b.h);
        if (sel.size === 1 && f.kind === 'box') {
          if (drag?.type.startsWith('box-')) for (const n of doc.nodes) if (inBox(n, f.o)) o += ring(n.id, 'stroke-width="1.5" stroke-dasharray="4 4"'); // what it holds now
          o += boxHandles(b);
        }
      }
    }
    if (link?.from && find(link.from)) { const b = G.boxes[link.from][0]; o += ring(link.from, 'stroke-width="3"') + `<text x="${b.x + b.w / 2}" y="${b.y - 14}" text-anchor="middle" font-size="${13 / view.k}" font-weight="bold" fill="${SEL}">Start</text>`; }
    if (drop) {
      const f = find(drop);
      if (f?.kind === 'node') { const b = G.boxes[drop][0]; o += `<rect x="${b.x - 8}" y="${b.y - 8}" width="${b.w + 16}" height="${b.h + 16}" fill="${SEL}" fill-opacity=".12" stroke="${SEL}" stroke-width="2.5" pointer-events="none"/>`; }
      if (f?.kind === 'edge') o += `<polyline points="${G.edges[drop].pts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${SEL}" stroke-opacity=".35" stroke-width="14" stroke-linecap="round" pointer-events="none"/>`;
    }
    return o;
  }
  // A container holds the items whose middle is inside it.
  const inBox = (n, c) => !n.on && n.x > c.x && n.x < c.x + c.w && n.y > c.y && n.y < c.y + c.h;
  const toDoc = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k }; };
  let fitted = '', fitSize = ''; // the view right after the last fit, and what decided the size of the canvas then
  const canvasSize = () => `${innerWidth}x${innerHeight} ${document.querySelector('main').className}`; // the window and the sidebars decide it
  function fitView() {
    G = V.layout(doc);
    const r = svg.getBoundingClientRect(), b = G.bbox, k = b.w ? Math.min(1.4, (r.width - 80) / b.w, (r.height - 150) / b.h) : 1;
    view.k = Math.max(.2, k); view.x = r.width / 2 - (b.x + b.w / 2) * view.k; view.y = (r.height - 40) / 2 - (b.y + b.h / 2) * view.k;
    fitted = JSON.stringify(view); fitSize = canvasSize();
    draw();
  }
  function zoom(f, cx, cy) {
    const r = svg.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2;
    const k = Math.min(4, Math.max(.2, view.k * f)); view.x = cx - (cx - view.x) * k / view.k; view.y = cy - (cy - view.y) * k / view.k; view.k = k; draw();
  }
  let hintT;
  function hint(text, stay) { const h = $('hint'); h.textContent = text || ''; h.hidden = !text; clearTimeout(hintT); if (text && !stay) hintT = setTimeout(() => { h.hidden = true; }, 4500); }
  // Drawing an arrow takes two picks: link.from is empty until the first one is made.
  function setLink(l) {
    link = l; temp = ''; drop = null;
    $('t-arrow').setAttribute('aria-pressed', !!l); svg.classList.toggle('arrow', !!l);
    if (!l) hint(''); else { closePop(); hint(l.from ? 'Now click the object the arrow points to. Press Esc to cancel.' : 'Click the object where the arrow starts.', true); }
  }
  // The object to connect to. Its label and annotations count as part of it.
  function objectAt(p, pad = 10) {
    let best = null, near = Infinity;
    for (const n of doc.nodes) if (!n.on && G.boxes[n.id].some(b => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad)) { const d = Math.hypot(p.x - n.x, p.y - n.y); if (d < near) { near = d; best = n; } }
    return best;
  }
  function rubber(from, p) {
    const t = objectAt(p); drop = t && t.id !== from ? t.id : null;
    const s = G.pos[from], e = drop ? G.pos[drop] : p, L = Math.hypot(e.x - s.x, e.y - s.y) || 1, ux = (e.x - s.x) / L, uy = (e.y - s.y) / L;
    const a = G.boxes[from][0].w / 2 + 8, z = drop ? G.boxes[drop][0].w / 2 + 10 : 0;
    if (L < a + z + 12) { temp = ''; return; }
    const x = e.x - ux * z, y = e.y - uy * z;
    temp = `<g pointer-events="none"><path d="M${s.x + ux * a} ${s.y + uy * a}L${x - ux * 9} ${y - uy * 9}" stroke="${SEL}" stroke-width="2.5"/><path d="M${x} ${y}L${x - ux * 13 - uy * 6} ${y - uy * 13 + ux * 6}L${x - ux * 13 + uy * 6} ${y - uy * 13 - ux * 6}Z" fill="${SEL}"/></g>`;
  }

  // ---------- Questions asked right on the canvas ----------
  function openPop(id, kind, html, bind) { pop = { id, kind }; $('pop').innerHTML = html; $('pop').hidden = false; $('pop').className = kind; bind($('pop')); placePop(); }
  function closePop() { pop = null; $('pop').hidden = true; }
  function placePop() {
    const el = $('pop'), f = pop && find(pop.id);
    if (!f || (drag && drag.moved) || link || picking) { el.hidden = true; if (pop && !f) pop = null; return; }
    el.hidden = false;
    let b, steep = false;
    if (f.kind === 'edge') {
      // Keep clear of this arrow, of the arrows that run beside it, and of the things they carry.
      const near = doc.edges.filter(e => e.id === pop.id || (e.from === f.o.from && e.to === f.o.to) || (e.from === f.o.to && e.to === f.o.from)), ids = new Set(near.map(e => e.id));
      const all = [...near.map(e => { const c = G.edges[e.id].at(.5); return { x: c.x - 8, y: c.y - 8, w: 16, h: 16 }; }), ...doc.nodes.filter(n => ids.has(n.on)).flatMap(n => G.boxes[n.id])];
      const x = Math.min(...all.map(q => q.x)), y = Math.min(...all.map(q => q.y)), s = G.edges[pop.id].sideAt(.5);
      b = { x, y, w: Math.max(...all.map(q => q.x + q.w)) - x, h: Math.max(...all.map(q => q.y + q.h)) - y }; steep = Math.abs(s.x) > .6;
    } else b = bounds(f);
    const W = svg.clientWidth, H = svg.clientHeight, w = el.offsetWidth, h = el.offsetHeight, gap = f.kind === 'edge' ? 10 : f.kind === 'node' && !f.o.on ? 46 : 14;
    let x = view.x + (b.x + b.w / 2) * view.k - w / 2, y = view.y + (b.y + b.h) * view.k + gap;
    if (y + h > H - 74) y = view.y + b.y * view.k - gap - h;
    if (steep) { x = view.x + (b.x + b.w) * view.k + gap + 14; const left = view.x + b.x * view.k - gap - 14 - w; if (x + w > W - 8) x = left >= 8 ? left : W - w - 8; y = view.y + (b.y + b.h / 2) * view.k - h / 2; }
    el.style.left = Math.max(8, Math.min(W - w - 8, x)) + 'px'; el.style.top = Math.max(8, Math.min(H - h - 8, y)) + 'px';
  }
  function askCIA(id) {
    const tri = () => find(id).o;
    openPop(id, 'ask', `<b>What does the attack breach here?</b><p>Check all that apply.</p>${['C', 'I', 'A'].map(c => `<label class="check"><input type="checkbox" id="q-${c}" ${tri().text.includes(c) ? 'checked' : ''}>${V.CIA_NAMES[c]}</label>`).join('')}<button type="button" class="primary" id="q-done">Done</button>`, el => {
      for (const c of ['C', 'I', 'A']) $('q-' + c).onchange = () => { change(() => { tri().text = ['C', 'I', 'A'].filter(x => $('q-' + x).checked).join(''); }, 'cia' + id); if (tab === 'pick') showPane(); };
      $('q-done').onclick = closePop; $('q-C').focus({ preventScroll: true });
    });
  }
  const isThing = key => { const c = V.icon(doc, key).cat; return key !== 'cia-triangle' && ['thing', 'extra', 'custom'].includes(c); };
  const arrowsOf = id => doc.edges.filter(e => e.from === id || e.to === id);
  function askRole(id) {
    const f = find(id), now = f.kind === 'ann' || f.o.on ? 'component' : 'thing', name = V.icon(doc, f.o.icon).name;
    const alone = now === 'thing' && !doc.nodes.some(n => n.id !== id);
    openPop(id, 'ask', `<b>What is this ${esc(name)}?</b><button type="button" class="line" id="q-thing"><b>Thing</b>The primary item</button><button type="button" class="line" id="q-comp" ${alone ? 'disabled' : ''}><b>Component</b>${alone ? 'Needs another item on the canvas to modify' : arrowsOf(id).length ? 'Modifier of a thing or an arrow. You will see what happens to its own arrows first.' : 'Modifier of a thing or an arrow'}</button>`, () => {
      $('q-thing').onclick = () => { closePop(); if (now === 'component') makeThing(id); };
      $('q-comp').onclick = () => { closePop(); if (now === 'thing') pickHost(id); };
      $(now === 'component' ? 'q-comp' : 'q-thing').focus({ preventScroll: true });
    });
  }
  // Arrows cannot end on something that is carried by an arrow, so a thing with arrows needs a host that stands on its own.
  const canHost = n => n.id !== picking && n.ann.length < 3 && !(n.on && arrowsOf(picking).length);
  // An arrow can carry anything except the two items that it joins.
  const canCarry = e => e.from !== picking && e.to !== picking;
  function pickHost(id) { picking = id; hint(`Drag it onto the item${doc.edges.some(canCarry) ? ' or arrow' : ''} it belongs to, or click that item. Press Esc to keep it as a thing.`, true); draw(); }
  // What the component would go onto at a point: an item, counting its label and components as part of it, or an arrow.
  function hostAt(p) {
    const t = under(p, picking); if (t?.kind === 'node') return t;
    const n = doc.nodes.find(n => n.id !== picking && !n.on && G.boxes[n.id].some(b => p.x > b.x - 4 && p.x < b.x + b.w + 4 && p.y > b.y - 4 && p.y < b.y + b.h + 4));
    return n ? { kind: 'node', id: n.id, o: n } : t;
  }
  // While it is dragged, an item under the pointer or under the middle of the component comes before an arrow.
  const hostFor = (p, o) => { const a = [hostAt(p), hostAt(o)].filter(Boolean); return a.find(t => t.kind === 'node' && canTake(t)) || a.find(canTake) || a[0]; };
  const canTake = t => !!t && (t.kind === 'node' ? canHost(t.o) : canCarry(t.o));
  // Attaches the component that is being placed. It stays in hand if this target cannot take it.
  function giveTo(t) {
    if (!canTake(t)) { hint(t.kind === 'edge' ? 'That arrow is connected to this item. Choose another arrow or item.' : t.o.ann.length >= 3 ? 'That item already has three annotations. Choose another one.' : 'That item is on an arrow, so the arrows of this one could not move to it. Choose another item, or the arrow itself.', true); return; }
    const who = picking; picking = null; drop = null; hint('');
    if (t.kind === 'node') checkComponent(who, t.o); else checkCarried(who, t.o);
  }
  // A component has no arrows, label or components of its own, so say what will happen to them first.
  function checkCarried(id, arrow) {
    const n = find(id).o, gone = arrowsOf(id), many = gone.length > 1, notes = [], name = k => esc(V.nameOf(doc, doc.nodes.find(x => x.id === arrow[k])));
    if (gone.length) notes.push(`${many ? gone.length + ' arrows' : '1 arrow'} connected to it will be deleted${doc.nodes.some(q => gone.some(e => e.id === q.on)) ? ', along with the icons on ' + (many ? 'them' : 'it') : ''}.`);
    if (doc.steps.some(s => s.marks.some(m => m.on === id))) notes.push('Its step number will come off the diagram. The written step stays.');
    if (notes.length) warn(id, `the arrow from ${name('from')} to ${name('to')}`, notes, () => carryIt(id, arrow)); else carryIt(id, arrow);
  }
  function carryIt(id, arrow) {
    change(() => {
      const n = find(id).o; doc.edges = doc.edges.filter(e => e.from !== id && e.to !== id);
      n.on = arrow.id; n.size = 44; delete n.dx; delete n.dy; for (const a of n.ann) { a.size = a.icon === 'cia-triangle' ? 30 : 24; delete a.dx; delete a.dy; }
      for (const s of doc.steps) s.marks = s.marks.filter(m => m.on !== id);
      V.prune(doc); doc.steps = doc.steps.filter(s => s.marks.length || s.text.trim());
    });
    select([id], 'pick');
  }
  function warn(id, to, notes, go) {
    select([id], 'pick');
    openPop(id, 'ask', `<b role="alert">Make this ${esc(V.icon(doc, find(id).o.icon).name)} a component of ${to}?</b><ul>${notes.map(t => `<li>${t}</li>`).join('')}</ul><button type="button" class="line" id="q-go">Make it a component</button><button type="button" class="line" id="q-no">Cancel</button>`, () => {
      $('q-go').onclick = () => { closePop(); go(); };
      $('q-no').onclick = () => { closePop(); draw(); };
      $('q-no').focus({ preventScroll: true });
    });
  }
  function checkComponent(id, host) {
    const n = find(id).o, all = arrowsOf(id), gone = all.filter(e => e.from === host.id || e.to === host.id), moved = all.length - gone.length, to = esc(V.nameOf(doc, host)), notes = [];
    const arrows = k => k > 1 ? `${k} arrows` : '1 arrow';
    if (moved) notes.push(`${arrows(moved)} will move to ${to}.`);
    if (gone.length) notes.push(`${arrows(gone.length)} between it and ${to} will be deleted${doc.nodes.some(q => gone.some(e => e.id === q.on)) ? ', along with the icons on ' + (gone.length > 1 ? 'them' : 'it') : ''}.`);
    if (n.label.trim()) notes.push('Its label will be deleted.');
    if (n.ann.length) notes.push(`${n.ann.length > 1 ? n.ann.length + ' components' : '1 component'} on it will be deleted.`);
    if (notes.length) warn(id, to, notes, () => makeComponent(id, host)); else makeComponent(id, host);
  }
  function makeComponent(id, host) {
    const n = find(id).o;
    change(() => {
      for (const e of arrowsOf(id)) { if (e.from === id) e.from = host.id; if (e.to === id) e.to = host.id; delete e.bend; e.corner = false; }
      doc.edges = doc.edges.filter(e => e.from !== e.to || e.from !== host.id);
      for (const s of doc.steps) { const there = s.marks.some(m => m.on === host.id); s.marks = s.marks.filter(m => m.on !== id || !there); for (const m of s.marks) if (m.on === id) { m.on = host.id; delete m.dx; delete m.dy; } }
      doc.nodes = doc.nodes.filter(x => x !== n);
      host.ann.push({ id, icon: n.icon, size: host.on ? 24 : 28, text: n.text, color: n.color });
      V.prune(doc);
    });
    select([id], 'pick');
  }
  function makeThing(id) {
    change(() => {
      const f = find(id), on = (f.host || f.o).on;
      let p = G.pos[f.host ? f.host.id : id];
      if (on) { const m = G.edges[on].at(.5), d = Math.hypot(p.x - m.x, p.y - m.y) || 1; p = { x: m.x + (p.x - m.x) / d * 130, y: m.y + (p.y - m.y) / d * 130 }; } // clear of the arrow
      const q = freeSpot(p);
      if (f.host) { f.host.ann = f.host.ann.filter(a => a !== f.o); newNode(f.o.icon, q.x, q.y, { id, text: f.o.text, color: f.o.color }); }
      else { for (const k of ['on', 'dx', 'dy']) delete f.o[k]; Object.assign(f.o, q, { size: 64 }); }
    });
    select([id], 'pick');
  }
  const freeSpot = c => { for (let i = 0; i < 80; i++) { const a = i * 2.4, d = 51 * Math.sqrt(i), p = { x: Math.round((c.x + Math.cos(a) * d) / 10) * 10, y: Math.round((c.y + Math.sin(a) * d) / 10) * 10 }; if (!doc.nodes.some(n => !n.on && Math.hypot(n.x - p.x, n.y - p.y) < 130)) return p; } return c; };
  const DIRS = e => [['to', e.from, e.to], ['from', e.to, e.from], ['both', e.from, e.to]];
  function directions(e) {
    const nm = id => V.nameOf(doc, doc.nodes.find(n => n.id === id));
    return DIRS(e).map(([k, a, b]) => {
      const p = G.pos[a], q = G.pos[b], ang = Math.round(Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI), on = k === 'both' ? e.both : k === 'to' && !e.both;
      return `<button type="button" class="line" data-dir="${k}" aria-pressed="${on}"><svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true"><g transform="rotate(${ang})" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M-9 0H9M4-5L9 0L4 5${k === 'both' ? 'M-4-5L-9 0L-4 5' : ''}"/></g></svg><span>${k === 'both' ? 'Both ways' : 'To ' + esc(nm(b))}</span></button>`;
    }).join('');
  }
  const bindDirections = (el, id) => el.querySelectorAll('[data-dir]').forEach(b => { b.onclick = () => { const e = find(id).o, k = b.dataset.dir; change(() => { if (k === 'from') { [e.from, e.to] = [e.to, e.from]; } e.both = k === 'both'; }); paint(); showPane(); edgeBar(id); }; });
  function edgeBar(id) { const e = find(id)?.o; if (e && e.from !== e.to) openPop(id, 'bar', directions(e), el => bindDirections(el, id)); }

  const within = (p, b, pad) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;
  // The object or arrow under a point, for dropping things onto.
  function under(p, skip) {
    for (const n of [...doc.nodes].reverse()) { if (n.id === skip) continue; const b = G.boxes[n.id][0]; if (p.x > b.x - 6 && p.x < b.x + b.w + 6 && p.y > b.y - 6 && p.y < b.y + b.h + 6) return { kind: 'node', id: n.id, o: n }; }
    for (const e of doc.edges) if (G.edges[e.id].pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 20)) return { kind: 'edge', id: e.id, o: e };
    return null;
  }
  function connect(a, b) {
    let id;
    change(() => { const e = { id: V.uid(), from: a, to: b, both: false, dash: false, corner: false, color: '' }; doc.edges.push(e); uniqueStep(e.id); id = e.id; });
    paint(); select([id], 'pick');
    return id;
  }
  function select(ids, go) { sel = new Set(ids); if (go) tab = go; else if (tab === 'pick' && !sel.size) tab = 'write'; draw(); showPane(); offer(); }
  // Whatever is selected decides which question or toolbar shows on the canvas.
  function offer() { closePop(); const f = only(); if (f?.kind === 'edge') { paint(); edgeBar(f.o.id); } else if (f?.o.icon === 'cia-triangle' && !f.o.text) askCIA(f.o.id); }

  // ---------- Pointer work on the canvas ----------
  const touches = new Map(); let pinch = null;
  svg.addEventListener('pointerdown', e => {
    if (e.button === 2) return;
    svg.focus({ preventScroll: true }); paint();
    touches.set(e.pointerId, e);
    if (touches.size === 2) { endDrag(); const [a, b] = [...touches.values()]; pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); return; }
    svg.setPointerCapture(e.pointerId);
    const p = toDoc(e), h = e.target.closest('[data-h]')?.dataset.h, id = e.target.closest('[data-id]')?.dataset.id;
    let f = id && find(id);
    const before = snap();
    if (picking) {
      const t = hostAt(p), o = find(picking)?.o, b = o && G.boxes[picking][0];
      if (o && !o.on && within(p, b, 6)) drag = { type: 'move', items: [{ o, kind: 'xy', x: o.x, y: o.y }], p, before, giving: picking }; // drag it to where it belongs
      else if (t) giveTo(t);
      else { picking = null; drop = null; hint('It stays a thing.'); draw(); }
      return;
    }
    if (link) {
      const t = objectAt(p);
      if (!t) { setLink(null); draw(); return; }
      if (!link.from) { setLink({ from: t.id }); drag = { type: 'connect', from: t.id, p }; draw(); }
      else if (t.id === link.from) hint('That is where the arrow starts. Click a different object.', true);
      else { const a = link.from; setLink(null); connect(a, t.id); }
      return;
    }
    if (h === 'connect') { const from = e.target.closest('[data-h]').dataset.from; closePop(); drag = { type: 'connect', from, p }; return; }
    if (h) { const f1 = only(); drag = { type: h, f: f1, was: { ...f1.o }, before, p, c: f1.kind === 'ann' ? G.ann[f1.o.id] : G.pos[f1.o.id] }; return; }
    // Inside a container, a click selects it. A drag moves the view, unless the container is already selected.
    const inside = e.target.classList.contains('in') && e.button !== 1 ? id : null;
    if (inside && (e.shiftKey || !sel.has(id))) f = null;
    if (e.button === 1 || !f) { drag = e.shiftKey && e.button !== 1 ? { type: 'marquee', p } : { type: 'pan', inside, cx: e.clientX, cy: e.clientY, vx: view.x, vy: view.y }; if (drag.type === 'pan') svg.classList.add('pan'); return; }
    if (e.shiftKey) { if (sel.has(id)) sel.delete(id); else sel.add(id); draw(); showPane(); return; }
    if (!sel.has(id)) select([id], 'pick'); else if (sel.size === 1 && tab !== 'pick') { tab = 'pick'; showPane(); }
    const items = [], push = (o, kind, base) => { if (!items.some(i => i.o === o)) items.push({ o, kind, ...base }); };
    for (const s of sel) {
      const q = find(s); if (!q) continue;
      if (q.kind === 'node') {
        if (!q.o.on) push(q.o, 'xy', { x: q.o.x, y: q.o.y });
        else { const c = G.edges[q.o.on].at(.5), g = G.pos[s]; push(q.o, 'd', { x: g.x - c.x, y: g.y - c.y }); }
      }
      if (q.kind === 'ann') { const g = G.ann[s], c = G.pos[q.host.id]; push(q.o, 'd', { x: g.x - c.x, y: g.y - c.y }); }
      if (q.kind === 'text') push(q.o, 'xy', { x: q.o.x, y: q.o.y });
      if (q.kind === 'mark') { const g = G.marks[s]; push(q.o, 'd', { x: g.x - g.base.x, y: g.y - g.base.y }); }
      if (q.kind === 'box') {
        push(q.o, 'xy', { x: q.o.x, y: q.o.y });
        const c = q.o; for (const n of doc.nodes) if (inBox(n, c)) push(n, 'xy', { x: n.x, y: n.y });
        for (const t of doc.texts) { const b = G.texts[t.id], tx = b.x + b.w / 2, ty = b.y + b.h / 2; if (tx > c.x && tx < c.x + c.w && ty > c.y && ty < c.y + c.h) push(t, 'xy', { x: t.x, y: t.y }); }
      }
    }
    if (items.length) drag = { type: 'move', items, p, before }; else drag = { type: 'none' };
    draw();
  });

  svg.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, e);
    if (pinch && touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = svg.getBoundingClientRect(); zoom(d / pinch, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); pinch = d; return; }
    if (!drag) {
      const q = toDoc(e);
      if (link?.from) { rubber(link.from, q); draw(); return; }
      if (link || picking) { const t = link ? objectAt(q) : hostAt(q), id = t && (link || canTake(t)) ? t.id : null; if ((id || null) !== drop) { drop = id || null; draw(); } return; }
      if (e.pointerType === 'touch') return;
      const h = e.target.closest('[data-h=connect]')?.dataset.from || objectAt(q, 6)?.id || (hover && objectAt(q, 34 / view.k)?.id === hover ? hover : null);
      if (h !== hover) { hover = h; draw(); }
      return;
    }
    const p = toDoc(e); let dx = p.x - (drag.p?.x || 0), dy = p.y - (drag.p?.y || 0);
    if (drag.type === 'pan') { view.x = drag.vx + e.clientX - drag.cx; view.y = drag.vy + e.clientY - drag.cy; draw(); return; }
    if ((['move', 'size', 'scale', 'bend', 'from', 'to'].includes(drag.type) || drag.type.startsWith('box-')) && !drag.moved) { if (Math.hypot(dx, dy) * view.k < 4) return; drag.moved = true; }
    if (drag.type === 'move') {
      const lead = drag.items.find(i => i.kind === 'xy'); guides = '';
      if (lead) {
        const s = v => Math.round(v / 10) * 10; dx = s(lead.x + dx) - lead.x; dy = s(lead.y + dy) - lead.y;
        // Line up with the centres of other objects.
        if (lead.o.icon) for (const n of doc.nodes) {
          if (n.on || drag.items.some(i => i.o === n)) continue;
          if (Math.abs(n.x - (lead.x + dx)) <= 7) { dx = n.x - lead.x; guides += `<path d="M${n.x} ${Math.min(n.y, lead.y + dy)}V${Math.max(n.y, lead.y + dy)}" stroke="${SEL}" stroke-width="${1 / view.k}" stroke-dasharray="4 3"/>`; }
          if (Math.abs(n.y - (lead.y + dy)) <= 7) { dy = n.y - lead.y; guides += `<path d="M${Math.min(n.x, lead.x + dx)} ${n.y}H${Math.max(n.x, lead.x + dx)}" stroke="${SEL}" stroke-width="${1 / view.k}" stroke-dasharray="4 3"/>`; }
        }
      }
      if (drag.wasOut !== false) drag.wasOut = middleOut(drag); // it can start partly hidden, and pulling it back in must not remove it
      for (const i of drag.items) if (i.kind === 'xy') { i.o.x = i.x + dx; i.o.y = i.y + dy; } else { i.o.dx = i.x + dx; i.o.dy = i.y + dy; }
      const off = outside(e.clientX, e.clientY) || (!drag.wasOut && middleOut(drag)), one = drag.items.length === 1 && drag.items[0].o;
      if (off) { guides = ''; follow(e.clientX, e.clientY, one.icon ? pic(V.icon(doc, one.icon)) : '', 'Let go to remove'); } else if (drag.off) unfollow();
      drag.off = off;
      if (drag.giving) { const t = off ? null : hostFor(p, one); drop = canTake(t) ? t.id : null; if (drop) guides = ''; }
    }
    if (drag.type === 'size') { const c = drag.f.o; c.w = Math.max(40, Math.round((p.x - c.x) / 10) * 10); c.h = Math.max(20, Math.round((p.y - c.y) / 10) * 10); }
    if (drag.type.startsWith('box-')) { // only the sides that were grabbed move
      const c = drag.f.o, w = drag.was, k = drag.type.slice(4), s = v => Math.round(v / 10) * 10, right = w.x + w.w, foot = w.y + w.h;
      if (k.includes('w')) { c.x = Math.min(s(w.x + dx), right - 80); c.w = right - c.x; }
      if (k.includes('e')) c.w = Math.max(s(right + dx) - w.x, 80);
      if (k.includes('n')) { c.y = Math.min(s(w.y + dy), foot - 60); c.h = foot - c.y; }
      if (k.includes('s')) c.h = Math.max(s(foot + dy) - w.y, 60);
    }
    if (drag.type === 'scale') { const small = drag.f.kind === 'ann', v = 2 * Math.max(Math.abs(p.x - drag.c.x), Math.abs(p.y - drag.c.y)) - 8; drag.f.o.size = Math.round(Math.max(small ? 16 : 28, Math.min(small ? 100 : 200, v)) / 2) * 2; }
    if (drag.type === 'bend') {
      const ed = drag.f.o, a = G.pos[ed.from], b = G.pos[ed.to], q = { ...p };
      if (ed.corner) for (const c of [a, b]) { if (Math.abs(q.x - c.x) < 12) q.x = c.x; if (Math.abs(q.y - c.y) < 12) q.y = c.y; }
      ed.bend = { x: q.x - (a.x + b.x) / 2, y: q.y - (a.y + b.y) / 2 };
      if (Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y) < 8) delete ed.bend;
    }
    if (drag.type === 'connect') { if (Math.hypot(dx, dy) * view.k > 6) drag.far = true; if (drag.far) rubber(drag.from, p); }
    if (drag.type === 'from' || drag.type === 'to') rubber(drag.type === 'from' ? drag.f.o.to : drag.f.o.from, p);
    if (drag.type === 'marquee') { drag.r = { x: Math.min(p.x, drag.p.x), y: Math.min(p.y, drag.p.y), w: Math.abs(dx), h: Math.abs(dy) }; const r = drag.r; temp = `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${SEL}" fill-opacity=".08" stroke="${SEL}" stroke-width="${1 / view.k}"/>`; }
    draw();
  });

  function endDrag() { if (drag?.off) unfollow(); drag = null; temp = ''; guides = ''; drop = null; svg.classList.remove('pan'); draw(); }
  // ---------- Dragging something off the canvas removes it ----------
  // Whether a point in the window is outside the white area. On a small window the sidebars lie over the canvas.
  function outside(x, y) {
    const b = $('stage').getBoundingClientRect(); if (x < b.left || x > b.right || y < b.top || y > b.bottom) return true;
    return !!document.elementFromPoint(x, y)?.closest('#library, #panel');
  }
  // An item goes when the pointer leaves the white area. A single object also goes when its middle does, because it would be hidden there.
  const middleOut = ({ items: [i, more] }) => { if (more || i.kind !== 'xy' || !i.o.icon) return false; const r = svg.getBoundingClientRect(); return outside(r.left + view.x + i.o.x * view.k, r.top + view.y + i.o.y * view.k); };
  // Everything that would go: what is dragged, the things on it and its arrows.
  function leaving(d) {
    const ids = new Set([...sel, ...d.items.map(i => i.o.id)]);
    for (const e of doc.edges) if (ids.has(e.from) || ids.has(e.to)) ids.add(e.id);
    for (const n of doc.nodes) { if (n.on && ids.has(n.on)) ids.add(n.id); if (ids.has(n.id)) for (const a of n.ann) ids.add(a.id); }
    for (const st of doc.steps) for (const m of st.marks) if (ids.has(m.on)) ids.add(m.id);
    return ids;
  }
  // The picture that follows the pointer, with a note under it.
  function follow(x, y, html, note = '') {
    let g = $('ghost'); if (!g) { g = document.createElement('div'); g.id = 'ghost'; document.body.append(g); }
    const want = html + (note && `<b>${note}</b>`); if (g.was !== want) { g.innerHTML = want; g.was = want; }
    if (note) { x = Math.max(80, Math.min(innerWidth - 80, x)); y = Math.max(32, Math.min(innerHeight - 64, y)); }
    g.classList.toggle('off', !!note); g.style.transform = `translate(${x}px,${y}px)`;
  }
  const unfollow = () => document.querySelectorAll('#ghost').forEach(g => g.remove());
  function removeDragged(d) {
    const now = doc; doc = JSON.parse(d.before);
    const one = d.items.length === 1 && find(d.items[0].o.id), was = doc.edges.length;
    const what = !one ? `${d.items.length} items were` : { node: () => `${V.nameOf(doc, one.o)} was`, ann: () => `${V.icon(doc, one.o.icon).name} was`, text: () => 'The text box was', box: () => 'The container was', mark: () => 'The step number was' }[one.kind]();
    doc.edits = now.edits; sel = new Set([...sel, ...d.items.map(i => i.o.id)]); removeSelected();
    const gone = was - doc.edges.length;
    hint(`${what} removed${gone ? `, along with ${gone > 1 ? gone + ' arrows' : '1 arrow'}` : ''}. Choose Undo to bring ${one && !gone ? 'it' : 'them'} back.`);
  }

  function pointerDone(e) {
    touches.delete(e.pointerId); if (pinch) { if (touches.size < 2) pinch = null; return; }
    if (!drag) return;
    const d = drag, t = drop; if (d.off) unfollow(); endDrag();
    const cancelled = e.type === 'pointercancel';
    if (d.giving && !d.off) { // it goes back to its place first, and from there onto the item it was dropped on
      const at = { x: d.items[0].o.x, y: d.items[0].o.y }; doc = JSON.parse(d.before); G = V.layout(doc); if (cancelled || !find(d.giving)) return;
      const on = d.moved ? hostFor(toDoc(e), at) : hostAt(d.p); if (on && (d.moved || on.kind === 'node')) giveTo(on); else pickHost(d.giving);
      return;
    }
    if (d.giving) { picking = null; hint(''); }
    if (d.before && d.moved) {
      if (cancelled) { doc = JSON.parse(d.before); return draw(); }
      if (d.off) return removeDragged(d);
      if (d.type === 'from' || d.type === 'to') { if (t && t !== d.f.o[d.type]) { d.f.o[d.type] = t; delete d.f.o.bend; } else return; }
      undo.push(d.before); redo = []; lastKey = ''; touched(); if (tab === 'pick') showPane(); return;
    }
    if (cancelled) return;
    if (d.type === 'connect') {
      if (d.far && t) { setLink(null); connect(d.from, t); }
      else if (d.far) { setLink(null); hint('No arrow was added. Let go on top of another object to connect them.'); offer(); draw(); }
      else { setLink({ from: d.from }); draw(); }
    }
    if (d.type === 'marquee' && d.r) { const r = d.r; select([...doc.nodes.filter(n => !n.on).filter(n => n.x > r.x && n.x < r.x + r.w && n.y > r.y && n.y < r.y + r.h), ...doc.containers.filter(c => c.x > r.x && c.y > r.y && c.x + c.w < r.x + r.w && c.y + c.h < r.y + r.h), ...doc.texts.filter(t => { const b = G.texts[t.id]; return b.x > r.x && b.y > r.y && b.x + b.w < r.x + r.w && b.y + b.h < r.y + r.h; })].map(x => x.id), 'pick'); }
    if (d.type === 'move' && !d.moved && sel.size === 1) tapped([...sel][0]);
    if (d.type === 'pan' && Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 4) { replacing = null; select(d.inside ? [d.inside] : [], d.inside && 'pick'); if (d.inside) lastTap = { id: d.inside, t: performance.now() }; }
  }
  svg.addEventListener('pointerup', pointerDone); svg.addEventListener('pointercancel', pointerDone);
  svg.addEventListener('pointerleave', () => { if (hover && !drag) { hover = null; draw(); } });
  svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * .008), e.clientX - r.left, e.clientY - r.top); else { view.x -= e.shiftKey ? e.deltaY : e.deltaX; view.y -= e.shiftKey ? 0 : e.deltaY; draw(); } }, { passive: false });
  // The canvas is redrawn on every press, so browsers do not report double clicks here. This spots them.
  let lastTap = { id: '', t: 0 };
  function tapped(id) {
    const twice = lastTap.id === id && performance.now() - lastTap.t < 400; lastTap = { id: twice ? '' : id, t: performance.now() };
    if (!twice) return offer();
    const f = find(id);
    if (f.kind === 'text') editText(id);
    else if (f.o.icon === 'cia-triangle') askCIA(id);
    else { openPanel(true); pane.querySelector('input[type=text],textarea')?.focus(); }
  }

  // ---------- Icon library ----------
  const pic = ic => ic.img ? `<svg viewBox="0 0 24 24"><image href="${esc(ic.img)}" width="24" height="24"/></svg>` : ic.strokes ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ic.strokes.map(p => `<path d="${esc(p)}"/>`).join('')}</svg>`
    : `<svg viewBox="0 0 ${ic.vb} ${ic.vb}" fill="currentColor">${ic.paths.map(p => `<path d="${p[0]}"${p[1] ? ' fill-rule="evenodd"' : ''}/>`).join('')}</svg>`;
  const cap = t => t[0].toUpperCase() + t.slice(1);
  // Extra icons are named "extra:<library>:<number>" until somebody uses one.
  const extra = key => { const [, lib, i] = key.split(':'), L = V.EXTRA.find(l => l.key === lib), [n, , shapes] = L.icons[+i], base = { name: cap(n.replace(/-/g, ' ')), cat: 'extra', vb: L.vb, from: L.label, named: !!L.named }; return L.stroke ? { ...base, strokes: shapes } : { ...base, paths: shapes.map(d => Array.isArray(d) ? d : [d]) }; };
  const lookup = key => key.startsWith('extra:') ? extra(key) : V.icon(doc, key);
  // Extra icons are copied into the diagram the first time they are used, so files stay self-contained.
  const own = key => { if (!key.startsWith('extra:')) { const ic = doc.icons[key]; if (ic) { delete doc.icons[key]; doc.icons[key] = ic; } return key; } const { from, named, ...ic } = extra(key), id = `x-${key.split(':')[1]}-${ic.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; delete doc.icons[id]; doc.icons[id] = ic; return id; };
  let moreVapor = false, moreExtra = false;
  const tile = (key, ic) => `<button type="button" class="tile" data-icon="${esc(key)}" aria-label="${esc(ic.name)}" title="${esc(ic.name)}">${pic(ic)}</button>`;
  function library() {
    const q = $('find').value.trim(), entries = Object.entries(V.ICONS), mine = Object.entries(doc.icons);
    let h = '';
    if (!q) {
      const shut = V.store.get('shut', []);
      const group = (key, name, list) => { const open = !shut.includes(key); return `<h3><button type="button" class="fold" data-fold="${key}" aria-expanded="${open}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 5.5L8 10.5L13 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${name}</button></h3>${open ? `<div class="grid">${list.map(([k, ic]) => tile(k, ic)).join('')}</div>` : ''}`; };
      const images = mine.filter(([, ic]) => ic.cat === 'custom'), extras = mine.filter(([, ic]) => ic.cat !== 'custom').reverse();
      if (images.length) h += group('images', 'Your own images', images);
      if (extras.length) h += group('added', 'Recently used extra icons', extras);
      for (const [cat, name] of [['actor', 'Actors'], ['thing', 'Things and Components'], ['action', 'Actions'], ['state', 'States']]) h += group(cat, name, entries.filter(([, ic]) => ic.cat === cat));
    } else {
      const hits = V.findIcons(q), few = moreVapor ? hits : hits.slice(0, 4);
      h += hits.length ? `<h3>VAPOR icons</h3><div class="list">${few.map(({ id }) => `<button type="button" class="tile" data-icon="${id}">${pic(V.ICONS[id])}<span><b>${esc(V.ICONS[id].name)}</b>${esc(V.ICONS[id].use)}</span></button>`).join('')}</div>${few.length < hits.length ? `<div class="row"><button type="button" class="line" id="more-vapor">Show ${hits.length - few.length} more</button></div>` : ''}` : '<h3>VAPOR icons</h3><p class="soft">None match. Try another word, or use an extra icon with a label.</p>';
      const ex = V.findExtra(q), n = moreExtra ? 240 : 40;
      h += `<h3>Extra icons</h3>${ex.length ? `<div class="grid">${ex.slice(0, n).map(({ key }) => tile(key, extra(key))).join('')}</div>${ex.length > n && !moreExtra ? `<div class="row"><button type="button" class="line" id="more-extra">Show ${Math.min(ex.length, 240) - n} more</button></div>` : ''}` : loading ? '' : '<p class="soft">None match.</p>'}${loading ? '<p class="soft">Loading extra icons...</p>' : failed ? '<p class="soft">Some extra icons could not be loaded. Check your connection and reload the page.</p>' : ''}`;
    }
    h += '<div class="row"><button type="button" class="line" id="mine">Add your own image</button></div>';
    $('icons').innerHTML = h;
  }
  // Icons from another library link to their credit. "src" is set in icons.js, and extra icons carry their library in their key.
  const SOURCES = { tabler: 'Tabler Icons', mdi: 'Material Design Icons', carbon: 'IBM Carbon', lucide: 'Lucide', phosphor: 'Phosphor Icons', hugeicons: 'Hugeicons', qingicon: 'QingIcon', 'fluent-emoji': 'Fluent Emoji', 'noun-project': 'Noun Project' };
  function credit(key, ic) {
    const from = ic.src || key.match(/^(?:extra:|x-)(tabler|mdi|carbon|product)[:-]/)?.[1], src = from === 'product' ? 'tabler' : from; if (!SOURCES[src]) return '';
    const text = `Icon credit: ${ic.by ? esc(ic.by) + ', ' : ''}${SOURCES[src]}`;
    return `<a class="credit" href="credits.html#${src}" target="_blank" rel="noopener" aria-label="${text} (opens in a new tab)" title="${text}"><svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="4.6" r="1.3" fill="currentColor"/><path d="M5.8 6.7h4.4v3.2H9.1v3H6.9v-3H5.8z" fill="currentColor"/></svg></a>`;
  }
  let shown;
  function advise(key) {
    shown = key;
    const ic = key && lookup(key);
    $('advice').innerHTML = ic ? `<b>${esc(ic.name)}</b>${credit(shown, ic)}<p>${esc(ic.use || (ic.named ? 'A general icon that fills in the product name as its label. It is not the product\'s logo.' : ic.cat === 'extra' ? 'Not part of VAPOR, so give it a label. From ' + (ic.from || 'an extra library') + '.' : 'Your own image. Give it a label so that readers know what it means.'))}</p>${ic.not ? `<p class="soft">${esc(ic.not)}</p>` : ''}` : '<b>Not sure which icon to use?</b><p class="soft">Describe what you want to show in the search box, or point at an icon to see when to use it.</p>';
  }
  // The extra libraries load the first time somebody uses the search box.
  const version = document.currentScript?.src.match(/\?.*$/)?.[0] || '';
  let loading = 0, asked = false, failed = false;
  function loadExtra() {
    if (asked) return; asked = true;
    for (const f of ['products', 'tabler', 'material', 'carbon']) {
      const el = document.createElement('script'), done = () => { loading--; if ($('find').value.trim()) library(); };
      loading++; el.src = `js/extra/${f}.js${version}`; el.onload = done; el.onerror = () => { failed = true; done(); }; document.head.append(el);
    }
  }
  let typed;
  $('find').addEventListener('focus', loadExtra);
  $('find').addEventListener('input', () => { loadExtra(); moreVapor = moreExtra = false; clearTimeout(typed); typed = setTimeout(() => { library(); $('icons').scrollTop = 0; }, 90); });
  $('icons').addEventListener('click', e => {
    const fold = e.target.closest('[data-fold]')?.dataset.fold;
    if (fold) { const shut = V.store.get('shut', []); V.store.set('shut', shut.includes(fold) ? shut.filter(x => x !== fold) : [...shut, fold]); library(); $('icons').querySelector(`[data-fold=${fold}]`).focus(); return; }
    if (e.target.id === 'more-vapor') { moreVapor = true; library(); }
    if (e.target.id === 'more-extra') { moreExtra = true; library(); }
    if (e.target.id === 'mine') $('file-icon').click();
  });
  $('file-icon').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const ic = await V.readIcon(f), id = 'x-' + V.uid(); change(() => { doc.icons[id] = ic; }); $('find').value = ''; library(); $('icons').scrollTop = 0; advise(id); hint('Your icon is at the top of the library. Drag it onto the canvas.'); } catch (err) { hint(err.message); }
  });
  // The description follows the mouse or the keyboard and goes back to the default message when they leave the icons.
  // It stays while somebody is on it, or on the way to it, so that they can reach the credit link.
  let settle, lastAt = null, nearing = false;
  const later = (key, ms) => { clearTimeout(settle); if (ms) settle = setTimeout(() => advise(key), ms); else advise(key); };
  const creditLink = () => $('advice').querySelector('a.credit');
  // Whether a move from a to b points at the description.
  function towards(a, b) {
    const r = $('advice').getBoundingClientRect(), dx = b.x - a.x, dy = b.y - a.y;
    const cross = (x, y) => dx * (y - a.y) - dy * (x - a.x), at = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
    const side = at.map(([x, y]) => cross(x, y)), ahead = at.some(([x, y]) => dx * (x - a.x) + dy * (y - a.y) > 0);
    return ahead && Math.min(...side) <= 0 && Math.max(...side) >= 0;
  }
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || carry) return;
    const p = { x: e.clientX, y: e.clientY };
    if (lastAt && Math.hypot(p.x - lastAt.x, p.y - lastAt.y) < 3) return;
    nearing = !!lastAt && !!creditLink() && towards(lastAt, p); lastAt = p;
    if (!e.target.closest?.('#library')) return;
    if (e.target.closest('#advice')) { clearTimeout(settle); return; }
    const key = e.target.closest('[data-icon]')?.dataset.icon;
    if (key !== shown) later(key, nearing ? 350 : key ? 0 : 120); else clearTimeout(settle);
  });
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch' && !carry && shown && !e.target.closest('#library')) later(undefined, 0); });
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !carry) later(undefined, 0); });
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !e.target.closest('#library')) later(undefined, 0); });
  $('icons').addEventListener('focusin', e => { const t = e.target.closest('[data-icon]'); if (t) later(t.dataset.icon, 0); });
  $('library').addEventListener('focusout', e => { const to = e.relatedTarget; if (to && !to.closest('#icons, #advice')) later(undefined, 0); });
  // The credit link comes right after its icon in the Tab order.
  let creditFor = null;
  $('icons').addEventListener('keydown', e => { const t = e.target.closest('[data-icon]'), a = creditLink(); if (e.key === 'Tab' && !e.shiftKey && t && a && shown === t.dataset.icon) { e.preventDefault(); creditFor = shown; a.focus(); } });
  $('advice').addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !creditFor || !e.target.closest('a.credit')) return;
    const all = [...$('icons').querySelectorAll('button')], i = all.findIndex(b => b.dataset.icon === creditFor), to = all[e.shiftKey ? i : i + 1];
    creditFor = null; if (i >= 0 && to) { e.preventDefault(); to.focus(); }
  });

  // Put an icon somewhere: onto an object, onto an arrow, or on the empty canvas.
  function place(key, p, target) {
    const ic = lookup(key);
    if (picking) { picking = null; hint(''); }
    if (replacing && find(replacing)) { const f = find(replacing); replacing = null; change(() => { f.o.icon = own(key); if (ic.named && f.kind === 'node' && !f.o.label) f.o.label = ic.name; if (!V.TEXT_SPOT[f.o.icon]) f.o.text = ''; }); hint(''); showPane(); library(); return; }
    let id;
    if (target?.kind === 'node') { if (ic.cat === 'actor') { hint('Actors stand on their own. Drop them on the empty canvas.'); return; } id = attach(own(key), target.o); }
    else if (target?.kind === 'edge') { change(() => { const s = V.isAnnotation(ic) ? 34 : 44; id = newNode(own(key), 0, 0, { on: target.id, size: s, label: ic.named ? ic.name : '' }).id; }); }
    else {
      if (V.isAnnotation(ic) && key !== 'cia-triangle') { hint(`${ic.name} describes something else. Drop it onto an object or an arrow.`); return; }
      change(() => { id = newNode(own(key), p.x, p.y, { label: ic.named ? ic.name : '' }).id; });
    }
    if (id) { paint(); select([id], 'pick'); if (!['node', 'edge'].includes(target?.kind) && isThing(find(id).o.icon)) askRole(id); if (ic.named && target?.kind === 'node') { library(); hint(`Components have no label. Add "${ic.name}" to the label of the object it sits on.`); } else if (key.startsWith('extra:')) { library(); const m = V.sameAs(ic.name); if (m) hint(`VAPOR already has "${m.name}". Use that one if it fits.`); } else if (doc.icons[key]) library(); }
  }
  // Dragging an icon out of the library. The whole window is watched, and not only the library, so a drag always ends, whatever happens to the icon or the pointer.
  let carry = null;
  $('icons').addEventListener('pointerdown', e => {
    const t = e.target.closest('[data-icon]'); if (!t || e.button) return;
    if (carry) { if (e.pointerId !== carry.pointer && carry.touch) return; letGo(); }
    carry = { key: t.dataset.icon, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', pointer: e.pointerId };
    if (!carry.touch) e.preventDefault();
    try { t.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    t.focus();
  });
  // Ends the drag and returns it. Nothing is added to the diagram here.
  function letGo() { const c = carry; carry = null; unfollow(); if (c) { c.over = drop; drop = null; draw(); } return c; }
  const overCanvas = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('#canvas');
  addEventListener('pointermove', e => {
    if (!carry || e.pointerId !== carry.pointer) return;
    if (!carry.touch && !(e.buttons & 1)) { letGo(); return; } // the button was released where the page could not see it
    if (!carry.ghost) {
      if (Math.hypot(e.clientX - carry.x, e.clientY - carry.y) < 6) return;
      closePop(); // it would be in the way
      carry.ghost = true;
    }
    const on = !!overCanvas(e); if (on) carry.been = true;
    follow(e.clientX, e.clientY, pic(lookup(carry.key)), carry.been && !on ? 'Let go to cancel' : '');
    const t = on ? under(toDoc(e)) : null, was = drop;
    drop = t && !(t.kind === 'node' && lookup(carry.key).cat === 'actor') ? t.id : null; if (drop !== was) draw();
  }, true);
  addEventListener('pointerup', e => {
    if (!carry || e.pointerId !== carry.pointer || e.button) return;
    const c = letGo(), f = c.over && find(c.over);
    if (!c.ghost) tap(c.key);
    else if (overCanvas(e)) place(c.key, toDoc(e), f && { kind: f.kind, id: c.over, o: f.o });
  }, true);
  addEventListener('pointercancel', e => { if (carry && e.pointerId === carry.pointer) letGo(); }, true);
  for (const t of ['blur', 'contextmenu', 'pagehide']) addEventListener(t, () => { if (carry) letGo(); });
  $('icons').addEventListener('dragstart', e => e.preventDefault()); // the browser's own dragging would take over
  $('icons').addEventListener('keydown', e => { const t = e.target.closest('[data-icon]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(t.dataset.icon); } });
  // A click adds the icon: annotations go onto the selection, and everything else goes to a free spot.
  function tap(key) {
    const ic = lookup(key), f = only();
    if (replacing) return place(key);
    if (V.isAnnotation(ic) && f) { if (f.kind === 'node') return place(key, null, { kind: 'node', id: f.o.id, o: f.o }); if (f.kind === 'edge') return place(key, null, { kind: 'edge', id: f.o.id, o: f.o }); if (f.kind === 'ann') return place(key, null, { kind: 'node', id: f.host.id, o: f.host }); }
    if (V.isAnnotation(ic) && key !== 'cia-triangle') return hint(`Select an object or an arrow first, then click ${ic.name}. You can also drag it there.`);
    if (f?.kind === 'edge' && ic.cat !== 'actor') return place(key, null, { kind: 'edge', id: f.o.id, o: f.o });
    const r = svg.getBoundingClientRect(), c = { x: (r.width / 2 - view.x) / view.k, y: (r.height / 2 - view.y) / view.k };
    place(key, freeSpot(c));
  }

  // ---------- Right-hand panel ----------
  const field = (id, label, value, type = 'text', attrs = '') => `<label for="${id}">${label}</label>` + (type === 'area' ? `<textarea id="${id}" ${attrs}>${esc(value)}</textarea>` : `<input id="${id}" type="text" value="${esc(value)}" autocomplete="off" ${attrs}>`);
  // The sidebar opens and closes. On a small window it lies over the canvas and starts closed.
  const slim = matchMedia('(max-width:900px)'), main = document.querySelector('main');
  // Keeps the diagram in place when the canvas changes size: it fits again if it was fitted, and otherwise stays in the middle.
  function reshape(fn) {
    const w = svg.clientWidth, h = svg.clientHeight; fn();
    const dx = svg.clientWidth - w, dy = svg.clientHeight - h; if (!doc || !w || !(dx || dy)) return;
    if (JSON.stringify(view) === fitted) fitView(); else { view.x += dx / 2; view.y += dy / 2; draw(); }
  }
  function openPanel(on, keep) {
    const b = $('b-side');
    reshape(() => main.classList.toggle('shut', !on));
    b.setAttribute('aria-expanded', on); b.setAttribute('aria-label', on ? 'Close the sidebar' : 'Open the sidebar'); b.title = b.getAttribute('aria-label');
    if (keep && !slim.matches) V.store.set('side', on);
  }
  const fitPanel = () => openPanel(!slim.matches && V.store.get('side', true) !== false);
  slim.addEventListener('change', fitPanel);
  // The icons sit on the left or under the diagram, and can be closed in both places. A phone only has room for them underneath, where they start closed.
  const phone = matchMedia('(max-width:700px)');
  let low = false, tucked = false;
  function placeIcons(open, under, keep) {
    low = under; tucked = !open;
    reshape(() => { main.classList.toggle('low', low); main.classList.toggle('tucked', tucked); });
    const b = $('b-icons'), d = $('b-dock');
    b.setAttribute('aria-expanded', open); b.setAttribute('aria-label', open ? 'Close the icons' : 'Open the icons'); b.title = $('tab-icons').title = b.getAttribute('aria-label');
    d.title = low ? 'Move the icons to the left of the diagram' : 'Move the icons under the diagram'; d.setAttribute('aria-label', d.title);
    d.querySelector('path').setAttribute('d', low ? 'M2 3h4.5v10H2z' : 'M2 9h12v4H2z');
    if (keep && !phone.matches) V.store.set('icons', { open, low });
  }
  const fitIcons = () => { const s = V.store.get('icons', null) || {}; placeIcons(!phone.matches && s.open !== false, phone.matches || s.low === true); };
  phone.addEventListener('change', fitIcons);
  function showPane() {
    for (const t of ['write', 'pick', 'check']) $('tab-' + t).setAttribute('aria-selected', t === tab);
    if (tab === 'write') writePane(); else if (tab === 'pick') pickPane(); else checkPane();
  }
  function writePane() {
    pane.innerHTML = field('w-title', 'Title', doc.title) + field('w-author', 'Your name (optional)', doc.author) + field('w-objective', 'Objective', doc.objective, 'area', 'placeholder="One sentence on what the attacker wants"')
      + `<label id="l-cia">CIA violation</label><div class="cia" role="group" aria-labelledby="l-cia">${['C', 'I', 'A'].map(c => `<label><input type="checkbox" id="w-${c}" ${doc.cia.includes(c) ? 'checked' : ''}>${V.CIA_NAMES[c]}</label>`).join('')}</div>`
      + field('w-type', 'Attack type', doc.attackType, 'text', 'list="attack-types" placeholder="CAPEC, ATT&amp;CK technique or CWE"')
      + `<h3>Steps</h3>${doc.steps.length ? '' : '<p class="soft">Draw an arrow and its step appears here.</p>'}${doc.steps.map((s, i) => `<div class="step" data-step="${esc(s.id)}"><b>${i + 1}.</b><textarea id="s-${esc(s.id)}" aria-label="Step ${i + 1}" placeholder="What happens in this step?">${esc(s.text)}</textarea><div><button type="button" data-up aria-label="Move step ${i + 1} up" ${i ? '' : 'disabled'}>&uarr;</button><button type="button" data-down aria-label="Move step ${i + 1} down" ${i < doc.steps.length - 1 ? '' : 'disabled'}>&darr;</button></div><button type="button" class="cut" data-cut aria-label="Delete step ${i + 1}" title="Delete step ${i + 1}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>`).join('')}`
      + field('w-desc', 'Description', doc.description, 'area', 'style="min-height:150px" placeholder="A paragraph on who attacks, why, how, and what happens in the end"');
    const bind = (id, k) => $(id).addEventListener('input', e => change(() => { doc[k] = e.target.value; }, k));
    bind('w-title', 'title'); bind('w-author', 'author'); bind('w-objective', 'objective'); bind('w-type', 'attackType'); bind('w-desc', 'description');
    for (const c of ['C', 'I', 'A']) $('w-' + c).addEventListener('change', () => change(() => { doc.cia = ['C', 'I', 'A'].filter(x => $('w-' + x).checked); }));
    pane.querySelectorAll('.step').forEach(el => {
      const get = () => doc.steps.find(s => s.id === el.dataset.step), area = el.querySelector('textarea');
      area.addEventListener('input', () => change(() => { get().text = area.value; }, 's' + el.dataset.step));
      area.addEventListener('focus', () => { sel = new Set(get().marks.map(m => find(m.on)?.kind === 'edge' ? m.on : m.id)); pane.querySelectorAll('.step').forEach(x => x.classList.toggle('on', x === el)); draw(); });
      const move = d => { change(() => { const i = doc.steps.indexOf(get()), [s] = doc.steps.splice(i, 1); doc.steps.splice(i + d, 0, s); }); showPane(); };
      el.querySelector('[data-cut]').onclick = () => {
        const s = get(), i = doc.steps.indexOf(s), shown = s.marks.length;
        change(() => { doc.steps.splice(i, 1); sel.clear(); }); showPane();
        hint(`Step ${i + 1} deleted${shown ? ', and its number is off the diagram' : ''}. Undo brings it back.`);
        const rest = pane.querySelectorAll('[data-cut]'); (rest[Math.min(i, rest.length - 1)] || pane).focus();
      };
      el.querySelector('[data-up]').onclick = () => move(-1); el.querySelector('[data-down]').onclick = () => move(1);
    });
  }
  const swatches = o => `<label>Color</label><div class="swatches">${COLORS.map(([v, n, c]) => `<button type="button" data-color="${v}" style="background:${c}" aria-label="${n}" title="${n}" aria-pressed="${(o.color || '') === v}"></button>`).join('')}</div>`;
  const stepPicker = id => {
    const cur = doc.steps.findIndex(s => s.marks.some(m => m.on === id));
    return `<label for="p-step">Step number</label><select id="p-step"><option value="">None</option>${doc.steps.map((s, i) => `<option value="${esc(s.id)}" ${i === cur ? 'selected' : ''}>${i + 1}. ${esc(s.text.slice(0, 40) || 'Not described yet')}</option>`).join('')}<option value="new">New step</option></select>${cur >= 0 ? field('p-text', `What happens in step ${cur + 1}?`, doc.steps[cur].text, 'area') : ''}`;
  };
  function pickPane() {
    const f = only();
    if (!f) {
      pane.innerHTML = sel.size ? `<p class="sum">${sel.size} parts selected</p><div class="row"><button type="button" class="line" id="p-wrap">Put in a container</button><button type="button" class="line" id="p-copy">Duplicate</button><button type="button" class="line" id="p-del">Delete</button></div>`
        : '<p class="sum">Nothing selected</p><p>Click an object, an arrow, an annotation or a number to change it.</p><p class="soft">Point at an object and drag one of its blue arrows to another object to connect them. Hold Shift and drag to select several things. Hold Ctrl and scroll to zoom.</p>';
      if (sel.size) { $('p-del').onclick = removeSelected; $('p-copy').onclick = () => paste(copySelected()); $('p-wrap').onclick = () => addContainer(true); }
      return;
    }
    const { kind, o } = f, ic = o.icon && V.icon(doc, o.icon);
    const arrowName = id => { const e = doc.edges.find(x => x.id === id), n = k => esc(V.nameOf(doc, doc.nodes.find(x => x.id === e[k]))); return `${n('from')} to ${n('to')}`; };
    let h = '';
    if (kind === 'node' || kind === 'ann') {
      h += `<p class="sum">${esc(ic.name)}</p>${kind === 'ann' ? `<p class="soft">On ${esc(V.nameOf(doc, f.host))}</p>` : o.on ? `<p class="soft">On the arrow from ${arrowName(o.on)}</p>` : ''}`;
      if (o.icon === 'cia-triangle') h += `<label id="l-tri">What is breached here?</label><div class="cia" role="group" aria-labelledby="l-tri">${['C', 'I', 'A'].map(c => `<label><input type="checkbox" data-tri="${c}" ${o.text.includes(c) ? 'checked' : ''}>${V.CIA_NAMES[c]}</label>`).join('')}</div>`;
      else if (V.TEXT_SPOT[o.icon]) h += field('p-inside', 'Text inside the icon', o.text, 'text', 'maxlength="12"');
      if (kind === 'node') h += field('p-label', 'Label under the icon', o.label, 'text', 'maxlength="80"');
      if (kind === 'node') h += `<h3>Annotations</h3>${o.ann.map(a => `<div class="part">${pic(V.icon(doc, a.icon))}<button type="button" data-go="${esc(a.id)}">${esc(V.icon(doc, a.icon).name)}</button><button type="button" data-rm="${esc(a.id)}" aria-label="Remove ${esc(V.icon(doc, a.icon).name)}">Remove</button></div>`).join('')}<p class="soft">${o.ann.length < 3 ? 'Drag an icon from the library onto this one, up to three.' : 'This has the maximum of three.'}</p>`;
      if (kind === 'node' && !o.on) h += stepPicker(o.id);
      h += `<label for="p-size">Size</label><input id="p-size" type="range" min="${kind === 'ann' ? 16 : 28}" max="${kind === 'ann' ? 100 : 200}" step="2" value="${o.size}">`;
      if (!ic.img) h += swatches(o);
      h += `<div class="row"><button type="button" class="line" id="p-swap">Change icon</button>${isThing(o.icon) ? `<button type="button" class="line" id="p-role">Thing or component</button>` : ''}${o.dx != null ? '<button type="button" class="line" id="p-reset">Reset position</button>' : ''}${kind === 'node' && !o.on ? '<button type="button" class="line" id="p-copy">Duplicate</button>' : ''}<button type="button" class="line" id="p-del">Delete</button></div>`;
    }
    if (kind === 'edge') {
      const n = id => esc(V.nameOf(doc, doc.nodes.find(x => x.id === id))), cargo = doc.nodes.filter(x => x.on === o.id);
      h += `<p class="sum">${n(o.from)} to ${n(o.to)}</p>${stepPicker(o.id)}${o.from === o.to ? '' : `<label id="l-dir">Points</label><div class="dirs" role="group" aria-labelledby="l-dir">${directions(o)}</div>`}<label class="check"><input type="checkbox" id="p-corner" ${o.corner ? 'checked' : ''}>Bends at a corner</label><label class="check"><input type="checkbox" id="p-dash" ${o.dash ? 'checked' : ''}>Dashed line</label>
      <h3>Carries</h3>${cargo.map(a => `<div class="part">${pic(V.icon(doc, a.icon))}<button type="button" data-go="${esc(a.id)}">${esc(V.nameOf(doc, a))}</button><button type="button" data-rm="${esc(a.id)}">Remove</button></div>`).join('')}<p class="soft">Drag an icon onto the arrow to show what is sent. Drag the middle dot to bend the arrow.</p>${swatches(o)}
      <div class="row">${o.bend ? '<button type="button" class="line" id="p-straight">Straighten</button>' : ''}<button type="button" class="line" id="p-del">Delete</button></div>`;
    }
    if (kind === 'box') h += `<p class="sum">Container</p>${field('p-label', 'Label', o.label, 'text', 'maxlength="100"')}<label class="check" style="margin-top:12px"><input type="checkbox" id="p-dash" ${o.dash ? 'checked' : ''}>Dashed border</label><p class="soft">Drag any side or corner to resize it. Moving a container moves everything inside it. Use containers for stages, for places, or for a problem and its solution.</p><div class="row"><button type="button" class="line" id="p-del">Delete</button></div>`;
    if (kind === 'text') h += `<p class="sum">Text box</p>${field('p-words', 'Text', o.text, 'area', 'maxlength="2000"')}<label for="p-size">Text size</label><input id="p-size" type="range" min="10" max="60" step="1" value="${o.size}"><label for="p-align">Alignment</label><select id="p-align">${['left', 'center', 'right'].map(a => `<option value="${a}" ${o.align === a ? 'selected' : ''}>${a[0].toUpperCase() + a.slice(1)}</option>`).join('')}</select><label class="check" style="margin-top:12px"><input type="checkbox" id="p-bold" ${o.bold ? 'checked' : ''}>Bold</label><label class="check"><input type="checkbox" id="p-border" ${o.border ? 'checked' : ''}>Border</label>${swatches(o)}<p class="soft" style="margin-top:12px">Drag the corner dot to resize the box. Double-click it to type.</p><div class="row"><button type="button" class="line" id="p-copy">Duplicate</button><button type="button" class="line" id="p-del">Delete</button></div>`;
    if (kind === 'mark') h += `<p class="sum">Step ${doc.steps.indexOf(f.step) + 1}</p>${field('p-text', 'What happens in this step?', f.step.text, 'area')}<p class="soft">Drag the number to move it. Change the order in the write-up.</p><div class="row">${o.dx != null ? '<button type="button" class="line" id="p-reset">Reset position</button>' : ''}<button type="button" class="line" id="p-del">Remove number</button></div>`;
    pane.innerHTML = h;

    const on = (id, ev, fn) => $(id)?.addEventListener(ev, fn), redo2 = fn => () => { change(fn); showPane(); };
    on('p-label', 'input', e => change(() => { o.label = e.target.value; }, 'l' + o.id));
    on('p-inside', 'input', e => change(() => { o.text = e.target.value; }, 't' + o.id));
    on('p-size', 'input', e => change(() => { o.size = +e.target.value; }, 'z' + o.id));
    on('p-words', 'input', e => change(() => { o.text = e.target.value; }, 'x' + o.id));
    on('p-align', 'change', e => change(() => { o.align = e.target.value; }));
    for (const k of ['bold', 'border']) on('p-' + k, 'change', e => change(() => { o[k] = e.target.checked; }));
    on('p-text', 'input', e => change(() => { (f.step || doc.steps.find(s => s.marks.some(m => m.on === o.id))).text = e.target.value; }, 'p' + o.id));
    on('p-step', 'change', e => { const v = e.target.value; change(() => { doc.steps.forEach(s => { s.marks = s.marks.filter(m => m.on !== o.id); }); if (v === 'new') uniqueStep(o.id); else if (v) doc.steps.find(s => s.id === v).marks.push({ id: V.uid(), on: o.id }); doc.steps = doc.steps.filter(s => s.marks.length || s.text.trim()); }); showPane(); });
    if (kind === 'edge') bindDirections(pane, o.id);
    on('p-role', 'click', () => askRole(o.id));
    for (const k of ['corner', 'dash']) on('p-' + k, 'change', e => change(() => {
      o[k] = e.target.checked;
      if (k === 'corner' && !o.corner) delete o.bend;
      if (k === 'corner' && o.corner && !o.bend) { const a = G.pos[o.from], b = G.pos[o.to]; o.bend = { x: (b.x - a.x) / 2, y: (a.y - b.y) / 2 }; if (Math.abs(b.x - a.x) < 30 || Math.abs(b.y - a.y) < 30) o.bend = Math.abs(b.x - a.x) < 30 ? { x: 90, y: 0 } : { x: 0, y: -90 }; }
    }));
    on('p-corner', 'change', () => { showPane(); $('p-corner').focus(); });
    on('p-straight', 'click', redo2(() => { delete o.bend; o.corner = false; }));
    on('p-reset', 'click', redo2(() => { delete o.dx; delete o.dy; }));
    on('p-del', 'click', removeSelected); on('p-copy', 'click', () => paste(copySelected()));
    on('p-swap', 'click', () => { replacing = o.id; hint('Click an icon in the library to use it here.', true); placeIcons(true, low, true); if (slim.matches) openPanel(false); });
    pane.querySelectorAll('[data-color]').forEach(b => { b.onclick = redo2(() => { o.color = b.dataset.color; }); });
    pane.querySelectorAll('[data-tri]').forEach(b => { b.onchange = () => change(() => { o.text = ['C', 'I', 'A'].filter(c => pane.querySelector(`[data-tri=${c}]`).checked).join(''); }); });
    pane.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => select([b.dataset.go], 'pick'); });
    pane.querySelectorAll('[data-rm]').forEach(b => { b.onclick = redo2(() => { doc.nodes = doc.nodes.filter(n => n.id !== b.dataset.rm); doc.nodes.forEach(n => { n.ann = n.ann.filter(a => a.id !== b.dataset.rm); }); }); });
  }
  let found = [];
  function feedback() { if (!G) return; found = V.check(doc, G); const n = found.filter(x => x.level === 'need').length; $('count').textContent = n && doc.nodes.length ? n : ''; if (tab === 'check') checkPane(); }
  function checkPane() {
    found = V.check(doc, G || V.layout(doc));
    const need = found.filter(x => x.level === 'need').length, look = found.filter(x => x.level === 'look').length;
    const groups = [...new Set(found.map(x => x.group))], rank = { need: 0, look: 1, ok: 2 };
    pane.innerHTML = `<p class="sum">${need ? `${need} ${need === 1 ? 'thing' : 'things'} to fix` : look ? 'All the required parts are there' : 'Nothing to fix'}</p><p class="soft">${look ? `${look} more ${look === 1 ? 'point is' : 'points are'} worth a look. ` : ''}These checks follow the VAPOR rules.</p>`
      + groups.map(g => `<h3>${g}</h3>${found.map((x, i) => [x, i]).filter(([x]) => x.group === g).sort((a, b) => rank[a[0].level] - rank[b[0].level]).map(([x, i]) => `<button type="button" class="fb ${x.level}" data-fb="${i}"><span class="sr">${esc(x.msg)}</span></button>${x.fix ? `<div class="row" style="margin-left:28px"><button type="button" class="line" data-fix="${i}">${esc(x.fix.label)}</button></div>` : ''}`).join('')}`).join('')
      + '<h3>Only a person can judge</h3><p class="soft">These checks cannot tell whether the scenario is realistic, whether the attack type is right, or whether the steps are true. Read it through, or ask a classmate to.</p>';
    pane.querySelectorAll('[data-fb]').forEach(b => { b.onclick = () => { const x = found[+b.dataset.fb]; if (x.ids.length) { sel = new Set(x.ids); draw(); } else if (!x.ids.length && ['Scenario description', 'Steps', 'Attack classification'].includes(x.group) && x.level !== 'ok') { tab = 'write'; showPane(); const id = /title/.test(x.msg) ? 'w-title' : /objective/i.test(x.msg) ? 'w-objective' : /attack type/.test(x.msg) ? 'w-type' : /description/.test(x.msg) ? 'w-desc' : /CIA/.test(x.msg) ? 'w-C' : ''; if (id) $(id)?.focus(); } }; });
    pane.querySelectorAll('[data-fix]').forEach(b => { b.onclick = () => { change(() => { doc.cia = found[+b.dataset.fix].fix.cia; }); paint(); checkPane(); }; });
  }
  for (const t of ['write', 'pick', 'check']) $('tab-' + t).onclick = () => { tab = t; showPane(); if (main.classList.contains('shut')) openPanel(true, true); };

  // ---------- Dialogs ----------
  const dlg = $('dlg'), body = $('dlg-body');
  function dialog(title, html, shut = 'Close') { body.innerHTML = `<button type="button" class="close" id="d-close">${shut}</button><h2>${title}</h2>${html}`; $('d-close').onclick = () => dlg.close(); if (!dlg.open) dlg.showModal(); }
  const when = s => new Date(s).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  function openDialog(err = '') {
    saveNow();
    readTabs();
    const list = V.store.keys('doc:').filter(id => id !== doc.id && !opened.some(x => x.id === id)).map(stored).filter(Boolean).sort((a, b) => b.modified.localeCompare(a.modified));
    dialog('Open a diagram', `<div class="drop" id="d-drop"><p>Drop a VAPOR file, PNG, SVG or PDF here.</p><button type="button" class="line" id="d-pick">Choose a file</button></div>${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
      ${list.length ? `<h3>Saved for later</h3><p class="soft">These are saved in ${Account.signedIn() ? 'your account' : 'this browser'}. Diagrams that are open in a tab are not listed.</p><div class="docs">${list.map((x, i) => `<div><button type="button" data-doc="${i}">${esc(nameOf(x))}<small>${esc(when(x.modified))}</small></button><button type="button" data-del="${i}" aria-label="Delete ${esc(x.title || 'untitled diagram')}">Delete</button></div>`).join('')}</div>` : ''}
      <p class="from">Open Example Files from <a href="examples.html">Examples page</a>.</p>`);
    dropZone($('d-drop'), fs => openFile(fs[0]));
    $('d-pick').onclick = () => { $('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); }; $('file').click(); };
    body.querySelectorAll('[data-doc]').forEach(b => { b.onclick = () => { const d = stored(list[+b.dataset.doc].id); if (d) { load(d); dlg.close(); } else openDialog('That diagram is no longer saved in this browser.'); }; });
    body.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { if (b.dataset.sure) { leaveTab(list[+b.dataset.del].id, true); openDialog(); } else { b.dataset.sure = 1; b.textContent = 'Really delete?'; } }; });
  }
  function dropZone(el, fn) {
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); }); el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); el.classList.remove('over'); if (e.dataTransfer.files.length) fn([...e.dataTransfer.files]); });
  }
  async function openFile(f) {
    try {
      const { doc: d } = await V.readFile(f), saved = !d.starter && V.store.get('doc:' + d.id, null), wasStarter = d.starter;
      if (saved && Date.parse(saved.modified) > Date.parse(d.modified)) {
        dialog('Which version do you want?', '<p>This browser has a newer version of the same diagram. Opening the file replaces it.</p><div class="row"><button type="button" class="line" id="v-old">Open the file</button><button type="button" class="primary" id="v-new">Keep the newer version</button></div>');
        $('v-old').onclick = () => { load(V.adopt(d)); dlg.close(); }; $('v-new').onclick = () => { load(V.clean(saved)); dlg.close(); };
        return;
      }
      load(V.adopt(d)); dlg.close(); if (wasStarter) hint('You opened a starter file, so this copy is now your own diagram.');
    } catch (e) { openDialog(e.message); }
  }

  // Opens a diagram file from this same website, named in the address: ?open=/folder/file.json
  // The address can name several files, as in ?open=one.json&open=two.json. Each one gets a tab, and the first one shows.
  // Everyone gets a copy of their own. "links" remembers which copy belongs to which file, so opening the link again returns to it.
  async function linkFile(path) {
    let url, res;
    try { url = new URL(path, location.href); } catch { /* not an address */ }
    if (!url || url.origin !== location.origin) throw new Error('The link does not lead to a diagram on this website.');
    url.pathname = url.pathname.replace(/^\/attack-pattern-lab\//i, '/attack-patterns/'); // the 101 Attack Patterns site had this name before, and old links still use it
    try { res = await fetch(url, { cache: 'no-cache' }); } catch { throw new Error('The diagram in the link could not be loaded. Check your connection and try the link again.'); }
    if (!res.ok) throw new Error('The diagram in the link was not found.');
    return (await V.readFile(await res.blob())).doc;
  }
  async function openLink(paths, otherwise) {
    const many = paths.length > 1;
    hint(many ? 'Opening the diagrams...' : 'Opening the diagram...', true);
    try {
      const files = await Promise.all(paths.map(linkFile));
      let first = '', kept = 0;
      for (const d of files) {
        const from = d.id, links = V.store.get('links', {});
        const fresh = () => { const mine = V.adopt({ ...structuredClone(d), starter: true }); V.store.set('links', { ...V.store.get('links', {}), [from]: mine.id }); return asCopy(mine); };
        let mine = null;
        try { mine = V.clean(V.store.get('doc:' + links[from], null)); } catch { /* not opened before, or deleted */ }
        if (mine?.edits) {
          load(mine);
          if (many) { kept++; first ||= doc.id; continue; }
          dialog('You have changed this diagram before', '<p>Your version is open. You can also open a new copy of the original. Your version stays in its own tab.</p><div class="row"><button type="button" class="line" id="v-old">Open a new copy</button><button type="button" class="primary" id="v-new">Keep my version</button></div>');
          $('v-old').onclick = () => { load(fresh()); dlg.close(); }; $('v-new').onclick = () => dlg.close(); $('v-new').focus();
        } else {
          const copy = fresh();
          if (mine) { copy.id = mine.id; asCopy(copy); V.store.set('links', { ...links, [from]: mine.id }); } // unchanged since last time, so use the same tab
          load(copy); first ||= doc.id; if (!many) hint('This is your own copy. Change it as you like.');
        }
      }
      if (many) { showTab(first); hint(`These are your own copies, one in each tab.${kept ? ' Where you had made changes before, your version is open.' : ''}`); }
    } catch (e) { if (blank()) load(otherwise()); openDialog(e.message); }
    history.replaceState(null, '', location.pathname + location.hash); // so that a reload does not open it again
  }

  let choice = 'pdf', withText = true;
  function exportDialog() {
    saveNow();
    const need = V.check(doc).filter(x => x.level === 'need').length;
    dialog('Export', `${need ? `<p>There ${need === 1 ? 'is 1 thing' : `are ${need} things`} to fix in Feedback. You can still export.</p>` : ''}
      <div class="cia" role="radiogroup" aria-label="File type">${[['pdf', 'PDF page (portrait)'], ['png', 'PNG image'], ['svg', 'SVG image'], ['json', 'JSON file']].map(([k, t]) => `<label><input type="radio" name="w" value="${k}" ${choice === k ? 'checked' : ''}>${t}</label>`).join('')}</div>
      <label class="check" id="x-row"><input type="checkbox" id="x-text" ${withText ? 'checked' : ''}>Include the write-up</label>
      <div class="preview" id="x-view"></div>
      <p id="x-note">This saves the diagram and its write-up as a file with no picture. Use it to keep a copy, or to carry on in another browser: choose Open there and pick the file.</p>
      <div class="row"><button type="button" class="primary" id="x-go"></button></div><p class="err" id="x-err" role="alert"></p>
      <p><b>Diagram ID ${doc.id}</b></p><p class="soft">Each export includes this ID and the diagram itself, so you can open it here again and keep working.</p>
      <h3>Reuse this diagram</h3><p class="soft">A starter file opens as a new diagram for everyone who uses it.</p><div class="row"><button type="button" class="line" id="x-start">Save as starter file</button><button type="button" class="line" id="x-dup">Duplicate this diagram</button></div>`);
    const parts = () => ({ writeup: withText });
    const show = () => {
      const pdf = choice === 'pdf', json = choice === 'json';
      $('x-row').hidden = pdf || json; $('x-view').hidden = json; $('x-note').hidden = !json; $('x-go').textContent = 'Export ' + choice.toUpperCase();
      if (json) return;
      const list = pdf ? V.portrait(doc) : [V.page(doc, parts()).svg];
      $('x-view').innerHTML = list.map((_, i) => `<img alt="Preview of the export${list.length > 1 ? `, page ${i + 1} of ${list.length}` : ''}">`).join('');
      $('x-view').classList.toggle('pages', pdf); $('x-view').scrollTop = 0;
      $('x-view').querySelectorAll('img').forEach((el, i) => { el.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(list[i]); });
    };
    body.querySelectorAll('[name=w]').forEach(r => { r.onchange = () => { choice = r.value; show(); }; });
    $('x-text').onchange = e => { withText = e.target.checked; show(); }; show();
    const run = fn => async () => { $('x-err').textContent = ''; try { await fn(); } catch (e) { $('x-err').textContent = e?.message || 'The file was not saved.'; } };
    $('x-go').onclick = run(async () => {
      const name = V.fileName(doc) + '.' + choice;
      if (choice === 'json') await V.save(V.fileName(doc) + '.vapor.json', V.toFile(doc), 'application/json');
      else if (choice === 'pdf') await V.save(name, await V.toPDF(doc));
      else if (choice === 'png') await V.save(name, await V.toPNG(doc, parts()));
      else await V.save(name, V.toSVG(doc, parts()), 'image/svg+xml');
    });
    $('x-start').onclick = run(() => V.save(V.fileName(doc) + '-starter.vapor.json', V.toFile({ ...doc, starter: true }), 'application/json'));
    $('x-dup').onclick = () => { const d = JSON.parse(snap()); Object.assign(d, { parent: d.id, id: V.newDiagramId(), edits: 0, created: new Date().toISOString(), title: d.title ? d.title + ' (copy)' : '' }); load(d); dlg.close(); hint('This is a new diagram. The original has its own tab.'); };
  }
  function addContainer(wrap) {
    paint();
    const ns = wrap ? doc.nodes.filter(n => sel.has(n.id) && !n.on) : [];
    let c;
    if (ns.length) { const b = ns.flatMap(n => G.boxes[n.id]), x = Math.min(...b.map(q => q.x)) - 30, y = Math.min(...b.map(q => q.y)) - 40; c = { x, y, w: Math.max(...b.map(q => q.x + q.w)) + 30 - x, h: Math.max(...b.map(q => q.y + q.h)) + 30 - y }; }
    else { const r = svg.getBoundingClientRect(); c = { x: Math.round(((r.width / 2 - view.x) / view.k - 180) / 10) * 10, y: Math.round(((r.height / 2 - view.y) / view.k - 120) / 10) * 10, w: 360, h: 220 }; }
    const o = { id: V.uid(), label: '', dash: false, ...c };
    change(() => doc.containers.push(o)); select([o.id], 'pick');
  }

  // ---------- Text boxes: typed right on the canvas ----------
  let editing = null;
  function addText() {
    const r = svg.getBoundingClientRect(), k = view.k, c = { x: (r.width / 2 - view.x) / k, y: (r.height / 2 - view.y) / k };
    paint();
    // Look for an empty spot, starting from the middle of the view.
    const taken = [...Object.values(G.boxes).flat(), ...Object.values(G.texts), ...Object.values(G.edges).flatMap(g => g.pts.map(q => ({ x: q.x, y: q.y, w: 0, h: 0 })))];
    let at = { x: c.x - 90, y: c.y - 20 };
    for (let i = 0; i < 120; i++) { const a = i * 2.4, d = 26 * Math.sqrt(i), q = { x: c.x - 90 + Math.cos(a) * d, y: c.y - 20 + Math.sin(a) * d }; if (!taken.some(b => b.x < q.x + 190 && b.x + b.w > q.x - 10 && b.y < q.y + 50 && b.y + b.h > q.y - 10)) { at = q; break; } }
    const t = { id: V.uid(), x: Math.round(at.x / 10) * 10, y: Math.round(at.y / 10) * 10, w: 180, h: 40, text: '', size: 16, bold: false, border: false, align: 'left', color: '' };
    setLink(null); picking = null;
    change(() => doc.texts.push(t)); paint(); select([t.id], 'pick'); editText(t.id);
  }
  function editText(id) { editing = id; const el = $('edit'); el.value = find(id).o.text; el.hidden = false; placeEditor(); el.focus({ preventScroll: true }); el.select(); }
  function placeEditor() {
    const el = $('edit'), t = editing && find(editing)?.o; if (!t) { if (editing) { editing = null; el.hidden = true; } return; }
    const b = G.texts[t.id], k = view.k;
    Object.assign(el.style, { left: view.x + b.x * k + 'px', top: view.y + b.y * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px', fontSize: t.size * k + 'px', padding: 6 * k + 'px', fontWeight: t.bold ? 'bold' : 'normal', textAlign: t.align, color: t.color || '#111' });
  }
  $('edit').addEventListener('input', e => { const id = editing; change(() => { find(id).o.text = e.target.value; }, 'x' + id); if ($('p-words')) $('p-words').value = e.target.value; });
  $('edit').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); svg.focus({ preventScroll: true }); } });
  $('edit').addEventListener('blur', () => {
    const id = editing; editing = null; $('edit').hidden = true;
    if (id && find(id) && !find(id).o.text.trim()) { change(() => { doc.texts = doc.texts.filter(t => t.id !== id); }, 'x' + id); sel.delete(id); showPane(); }
    draw();
  });

  // ---------- Buttons and keys ----------
  $('b-new').onclick = () => load(V.newDoc());
  $('b-open').onclick = () => openDialog();
  $('b-export').onclick = exportDialog;
  $('b-undo').onclick = () => step(undo, redo); $('b-redo').onclick = () => step(redo, undo);
  $('b-side').onclick = () => openPanel(main.classList.contains('shut'), true);
  $('b-icons').onclick = () => placeIcons(tucked, low, true); $('b-dock').onclick = () => placeIcons(true, !low, true);
  $('tab-icons').onclick = () => { placeIcons(true, low, true); if (!phone.matches) $('find').focus(); };
  $('t-arrow').onclick = () => { picking = null; setLink(link ? null : { from: null }); draw(); };
  $('t-container').onclick = () => addContainer(sel.size > 1);
  $('t-text').onclick = addText;
  $('t-in').onclick = () => zoom(1.2); $('t-out').onclick = () => zoom(1 / 1.2); $('t-fit').onclick = fitView;
  addEventListener('keydown', e => {
    if (dlg.open) return;
    if (carry && e.key === 'Escape') { e.preventDefault(); letGo(); return; }
    const typing = e.target.closest?.('input,textarea,select'), box = typing?.type === 'checkbox', k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
    if (cmd && k === 's') { e.preventDefault(); exportDialog(); return; }
    if (typing && !(box && (cmd || k === 'escape'))) return;
    if (cmd && k === 'z') { e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo); }
    else if (cmd && k === 'y') { e.preventDefault(); step(redo, undo); }
    else if (cmd && k === 'd') { e.preventDefault(); paste(copySelected()); }
    else if (cmd && k === 'c') { const c = copySelected(); if (c) V.store.set('clip', c); }
    else if (cmd && k === 'x') { const c = copySelected(); if (c) { V.store.set('clip', c); removeSelected(); } }
    else if (cmd && k === 'v') paste(V.store.get('clip', null));
    else if (cmd && k === 'a') { e.preventDefault(); select([...doc.nodes.filter(n => !n.on), ...doc.containers, ...doc.texts].map(x => x.id), 'pick'); }
    else if (cmd) return;
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeSelected(); }
    else if (k === 'escape') { if (picking) { if (drag?.giving) { doc = JSON.parse(drag.before); endDrag(); } picking = null; hint(''); draw(); } else if (link) { setLink(null); draw(); } else if (pop) { closePop(); draw(); } else { replacing = null; hint(''); select([]); } }
    else if (k === 'a') $('t-arrow').click();
    else if (k === 't') { e.preventDefault(); addText(); }
    else if (k.startsWith('arrow') && sel.size && document.activeElement === svg) {
      e.preventDefault(); const s = e.shiftKey ? 1 : 10, dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
      change(() => { for (const id of sel) { const f = find(id); if (f && (f.kind === 'box' || f.kind === 'text' || (f.kind === 'node' && !f.o.on))) { f.o.x += dx; f.o.y += dy; } } }, 'nudge');
    }
  });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); if (!dlg.open && e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]); });
  // The other pages open in this same window, so the diagram is saved on the way out, and Undo and the view are kept for the way back.
  const steps = most => Object.fromEntries([...left, [doc.id, { at: doc.modified, undo, redo, view }]].map(([id, x]) => [id, { at: x.at, undo: x.undo.slice(-most), redo: x.redo.slice(-most), view: x.view }]));
  const spot = () => JSON.stringify(view) === fitted && fitSize !== canvasSize() ? '' : canvasSize(); // empty when the window has changed since the view was fitted
  addEventListener('pagehide', () => { if (Account.leaving) return; saveNow(); for (const most of [50, 5, 0]) try { sessionStorage.setItem('vapor:steps', JSON.stringify({ spot: spot(), whole: JSON.stringify(view) === fitted, left: steps(most) })); break; } catch { /* too big: keep fewer */ } });
  addEventListener('beforeunload', e => { if (Account.leaving) return; saveNow(); if ((unsaved && !blank()) || [...left.values()].some(x => x.copy)) e.preventDefault(); }); // this browser could not save it, so ask first
  new ResizeObserver(() => draw()).observe($('stage'));
  $('attack-types').innerHTML = V.ATTACK_TYPES.map(t => `<option value="${esc(t)}">`).join('');

  // ---------- Start ----------
  // Diagrams from before there were tabs are all under "Saved for later", apart from the last one.
  const ids = V.store.keys('doc:'), last = V.store.get('last', ''), fresh = !ids.length && !V.store.get('tabs', null);
  opened = V.store.get('tabs', [{ id: last, title: '' }]).filter(x => ids.includes(x.id)).map(x => ({ id: x.id, title: x.title || stored(x.id)?.title || '' }));
  if (!fresh) writeTabs();
  const usual = () => { for (const x of [...opened.filter(x => x.id === last), ...opened]) { const d = stored(x.id); if (d) return d; } return fresh ? asCopy(V.firstExample()) : V.newDoc(); };
  const linked = new URLSearchParams(location.search).getAll('open').filter(Boolean).slice(0, 20);
  const ask = new URLSearchParams(location.search).get('do'); // New and Open on the other pages lead here
  let kept = {}; try { kept = JSON.parse(sessionStorage.getItem('vapor:steps')) || {}; for (const [id, x] of Object.entries(kept.left || {})) if (Array.isArray(x.undo) && Array.isArray(x.redo)) left.set(id, { ...x, copy: null }); } catch { /* nothing was kept */ }
  fitPanel(); fitIcons(); load(linked.length || ask === 'new' ? V.newDoc() : usual(), { stay: kept.spot === canvasSize() }); library(); advise();
  if (kept.whole && kept.spot === canvasSize()) { fitted = JSON.stringify(view); fitSize = canvasSize(); }
  if (ask) history.replaceState(null, '', location.pathname + location.hash);
  if (linked.length) openLink(linked, usual);
  else if (ask === 'new') svg.focus({ preventScroll: true });
  else if (ask === 'open') openDialog();
  else if (fresh) hint('This is an example. Change it, or choose New to start your own.');
  else if (blank() && ids.length) hint('This is a new diagram. The ones you saved for later are under Open.');
  document.fonts?.ready.then(draw);
  V.app = { get doc() { return doc; }, load }; // for tests and the browser console
}
