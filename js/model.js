// The diagram file format.
window.VAPOR = window.VAPOR || {};
{
  const V = VAPOR;
  const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U, so codes are easy to read aloud
  const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ABC[b % 32]).join('');
  V.uid = () => rand(10);
  V.newDiagramId = () => rand(4) + '-' + rand(4);
  V.store = {
    get(k, d) { try { const v = localStorage.getItem('vapor:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('vapor:' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem('vapor:' + k); } catch { /* storage is blocked */ } },
    keys(start) { try { return Object.keys(localStorage).filter(k => k.startsWith('vapor:' + start)).map(k => k.slice(6 + start.length)); } catch { return []; } },
  };
  let browser = V.store.get('browser', null);
  if (!/^[0-9A-Z]{4}$/.test(browser || '')) { browser = rand(4); V.store.set('browser', browser); }
  V.browser = browser;

  V.newDoc = (extra = {}) => ({
    format: 'vapor', version: 1, id: V.newDiagramId(), parent: null, starter: false,
    created: new Date().toISOString(), modified: new Date().toISOString(), edits: 0, browsers: [V.browser],
    title: '', author: '', objective: '', cia: [], attackType: '', description: '',
    steps: [], nodes: [], edges: [], containers: [], texts: [], icons: {}, ...extra,
  });

  // Files come from other people, so everything is rebuilt field by field.
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const num = (v, d, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  const id = v => /^[\w-]{1,40}$/.test(v) ? v : V.uid();
  const color = v => /^#[0-9a-f]{6}$/i.test(v) ? v : '';
  const arr = (v, n) => Array.isArray(v) ? v.slice(0, n).filter(x => x && typeof x === 'object') : [];
  const PATH = /^[\dMLHVCSQTAZmlhvcsqtaz.,eE\s+-]*$/;
  const IMG = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
  const off = (o, v) => { if (Number.isFinite(v.dx) && Number.isFinite(v.dy)) { o.dx = num(v.dx, 0, -3000, 3000); o.dy = num(v.dy, 0, -3000, 3000); } return o; };

  V.clean = raw => {
    if (!raw || raw.format !== 'vapor') throw new Error('This file does not hold a VAPOR diagram.');
    const d = V.newDoc();
    d.id = /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(raw.id) ? raw.id : d.id;
    d.parent = /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(raw.parent) ? raw.parent : null;
    d.starter = raw.starter === true;
    for (const k of ['created', 'modified']) d[k] = Number.isFinite(Date.parse(raw[k])) ? new Date(raw[k]).toISOString() : d[k];
    d.edits = Math.round(num(raw.edits, 0, 0, 1e9));
    d.browsers = (Array.isArray(raw.browsers) ? raw.browsers : []).filter(b => /^[0-9A-Z]{4}$/.test(b)).slice(0, 50);
    d.title = str(raw.title, 200); d.author = str(raw.author, 200); d.objective = str(raw.objective, 1000);
    d.attackType = str(raw.attackType, 300); d.description = str(raw.description, 8000);
    d.cia = ['C', 'I', 'A'].filter(c => Array.isArray(raw.cia) && raw.cia.includes(c));
    for (const [k, ic] of Object.entries(raw.icons && typeof raw.icons === 'object' ? raw.icons : {}).slice(0, 200)) {
      if (!/^x-[\w-]{1,80}$/.test(k) || !ic) continue;
      if (typeof ic.img === 'string' && IMG.test(ic.img) && ic.img.length < 700000) d.icons[k] = { name: str(ic.name, 60) || 'Custom icon', cat: 'custom', img: ic.img };
      else if (Array.isArray(ic.strokes) && ic.strokes.every(p => typeof p === 'string' && PATH.test(p))) d.icons[k] = { name: str(ic.name, 60) || 'Extra icon', cat: 'extra', vb: 24, strokes: ic.strokes.slice(0, 60) };
      else if (Array.isArray(ic.paths) && ic.paths.length < 80 && ic.paths.every(p => Array.isArray(p) && typeof p[0] === 'string' && PATH.test(p[0]))) d.icons[k] = { name: str(ic.name, 60) || 'Extra icon', cat: 'extra', vb: ic.vb === 32 ? 32 : 24, paths: ic.paths.map(p => p[1] ? [p[0], 1] : [p[0]]) };
    }
    // Network Device replaced the Hub and Switch icons. Diagrams made before that still open.
    const now = v => v === 'hub' || v === 'switch' ? 'network-device' : v;
    const icon = v => (Object.hasOwn(V.ICONS, v) || Object.hasOwn(d.icons, v)) ? v : null;
    d.steps = arr(raw.steps, 100).map(s => ({ id: id(s.id), text: str(s.text, 1000), marks: arr(s.marks, 40).map(m => off({ id: id(m.id), on: str(m.on, 40) }, m)) }));
    d.nodes = arr(raw.nodes, 400).filter(n => icon(now(n.icon))).map(n => {
      const o = off({ id: id(n.id), icon: now(n.icon), x: num(n.x, 0, -20000, 20000), y: num(n.y, 0, -20000, 20000), size: num(n.size, 64, 16, 240), label: str(n.label, 80), text: str(n.text, 12), color: color(n.color), ann: [] }, n);
      if (typeof n.on === 'string' && n.on) o.on = str(n.on, 40);
      o.ann = arr(n.ann, 3).filter(a => icon(now(a.icon))).map(a => off({ id: id(a.id), icon: now(a.icon), size: num(a.size, 28, 12, 120), text: str(a.text, 12), color: color(a.color) }, a));
      return o;
    });
    const has = new Set(d.nodes.map(n => n.id));
    d.edges = arr(raw.edges, 400).filter(e => has.has(e.from) && has.has(e.to)).map(e => {
      const o = { id: id(e.id), from: e.from, to: e.to, both: e.both === true, dash: e.dash === true, corner: e.corner === true, color: color(e.color) };
      if (e.bend && Number.isFinite(e.bend.x) && Number.isFinite(e.bend.y)) o.bend = { x: num(e.bend.x, 0, -5000, 5000), y: num(e.bend.y, 0, -5000, 5000) };
      return o;
    });
    d.containers = arr(raw.containers, 60).map(c => ({ id: id(c.id), x: num(c.x, 0, -20000, 20000), y: num(c.y, 0, -20000, 20000), w: num(c.w, 300, 40, 20000), h: num(c.h, 200, 40, 20000), label: str(c.label, 100), dash: c.dash === true }));
    d.texts = arr(raw.texts, 200).map(t => ({ id: id(t.id), x: num(t.x, 0, -20000, 20000), y: num(t.y, 0, -20000, 20000), w: num(t.w, 180, 40, 5000), h: num(t.h, 40, 20, 5000), text: str(t.text, 2000), size: num(t.size, 16, 8, 96), bold: t.bold === true, border: t.border === true, align: ['left', 'center', 'right'].includes(t.align) ? t.align : 'left', color: color(t.color) }));
    // Duplicate ids would confuse selection, and dangling references would crash the layout.
    const seen = new Set();
    for (const x of [...d.nodes, ...d.nodes.flatMap(n => n.ann), ...d.edges, ...d.containers, ...d.texts, ...d.steps, ...d.steps.flatMap(s => s.marks)]) {
      if (seen.has(x.id)) throw new Error('This file is damaged: two parts share one ID.');
      seen.add(x.id);
    }
    V.prune(d);
    return d;
  };

  // Drop anything that points at a part that is gone.
  V.prune = d => {
    const free = new Set(d.nodes.filter(n => !n.on).map(n => n.id));
    d.edges = d.edges.filter(e => free.has(e.from) && free.has(e.to));
    const edges = new Set(d.edges.map(e => e.id));
    d.nodes = d.nodes.filter(n => !n.on || edges.has(n.on));
    const all = new Set([...d.nodes.map(n => n.id), ...edges]);
    d.steps.forEach(s => { s.marks = s.marks.filter(m => all.has(m.on)); });
    return d;
  };

  // Gives every part a new ID.
  V.refresh = d => {
    const map = new Map(), f = i => { if (!map.has(i)) map.set(i, V.uid()); return map.get(i); };
    d.nodes.forEach(n => { n.id = f(n.id); if (n.on) n.on = f(n.on); n.ann.forEach(a => { a.id = f(a.id); }); });
    d.edges.forEach(e => { e.id = f(e.id); e.from = f(e.from); e.to = f(e.to); });
    [...d.containers, ...d.texts].forEach(c => { c.id = f(c.id); });
    d.steps.forEach(s => { s.id = f(s.id); s.marks.forEach(m => { m.id = f(m.id); m.on = f(m.on); }); });
    return d;
  };

  // Prepares a file that was just opened. A starter file becomes a new diagram.
  V.adopt = d => {
    if (d.starter) {
      V.refresh(d);
      Object.assign(d, { parent: d.id, id: V.newDiagramId(), starter: false, edits: 0, created: new Date().toISOString(), modified: new Date().toISOString(), browsers: [V.browser] });
    } else if (d.browsers.at(-1) !== V.browser) d.browsers.push(V.browser);
    return d;
  };

  // A checksum of the diagram.
  V.seal = d => {
    const s = 'vapor' + JSON.stringify(d);
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
  };

  V.icon = (d, k) => Object.hasOwn(V.ICONS, k) ? V.ICONS[k] : d.icons[k];
  V.isAnnotation = ic => ic.cat === 'action' || ic.cat === 'state';
  V.CIA_NAMES = { C: 'Confidentiality', I: 'Integrity', A: 'Availability' };
  V.nameOf = (d, n) => n.label || (n.text && n.icon !== 'cia-triangle' ? `${V.icon(d, n.icon).name} "${n.text}"` : V.icon(d, n.icon).name);
}
