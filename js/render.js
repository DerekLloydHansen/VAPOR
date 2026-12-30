// Works out where everything goes, and draws it as SVG. The editor and the exports share this code.
window.VAPOR = window.VAPOR || {};
{
  const V = VAPOR;
  const FONT = 'Arial, Helvetica, sans-serif', INK = '#111111';
  const esc = V.esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const r1 = v => Math.round(v * 10) / 10;
  const ctx = document.createElement('canvas').getContext('2d');
  const measure = (s, size, bold) => { ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; return ctx.measureText(s).width; };
  const inBox = (p, b, pad) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;
  const boxGap = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
  const lineGap = (q, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.min(1, Math.max(0, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y); };
  const span = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  // The distance between a box and a piece of line, 0 when they touch.
  function segGap(b, p, q) {
    if (boxGap(b, span(p, q)) > 60) return 60;
    let t0 = 0, t1 = 1; const dx = q.x - p.x, dy = q.y - p.y;
    for (const [v, lo, hi, s] of [[dx, b.x, b.x + b.w, p.x], [dy, b.y, b.y + b.h, p.y]]) {
      if (!v) { if (s < lo || s > hi) t1 = -1; continue; }
      const u = (lo - s) / v, w = (hi - s) / v; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
    }
    if (t0 <= t1) return 0;
    let m = Math.min(boxGap(b, { ...p, w: 0, h: 0 }), boxGap(b, { ...q, w: 0, h: 0 }));
    for (const x of [b.x, b.x + b.w]) for (const y of [b.y, b.y + b.h]) m = Math.min(m, lineGap({ x, y }, p, q));
    return m;
  }
  const nearest = (g, p) => { let best = 0, m = Infinity; for (let i = 1; i < 40; i++) { const q = g.at(i / 40), v = Math.hypot(q.x - p.x, q.y - p.y); if (v < m) { m = v; best = i / 40; } } return best; };
  const SLOTS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  function placeAnnotations(G, n, p, boxes = []) {
    boxes.push({ x: p.x - n.size / 2, y: p.y - n.size / 2, w: n.size, h: n.size });
    if (n.label) { const w = measure(n.label, 13) + 4; boxes.push({ x: p.x - w / 2, y: p.y + n.size / 2 + 2, w, h: 17 }); }
    let rowX = n.size / 2 + 2;
    n.ann.forEach((a, i) => {
      if (n.on) { // things carried on an arrow are small, so their annotations sit in a row beside them
        const dx = a.dx ?? rowX + a.size / 2, dy = a.dy ?? (n.size - a.size) / 2;
        if (a.dx == null) rowX += a.size + 2;
        G.ann[a.id] = { x: p.x + dx, y: p.y + dy };
        boxes.push({ x: p.x + dx - a.size / 2, y: p.y + dy - a.size / 2, w: a.size, h: a.size });
        return;
      }
      const [sx, sy] = SLOTS[i % 4];
      const dx = a.dx ?? sx * (n.size / 2 + a.size / 2 + 1), low = n.ann[i - 1];
      let dy = a.dy ?? sy * (n.size / 2 - a.size / 2 + (sy > 0 ? 3 : 0));
      // The upper annotation moves up if it would run into the one below it.
      if (sy < 0 && a.dy == null && low && low.dy == null) dy = Math.min(dy, n.size / 2 + 3 - low.size - a.size / 2 - 1);
      G.ann[a.id] = { x: p.x + dx, y: p.y + dy };
      boxes.push({ x: p.x + dx - a.size / 2, y: p.y + dy - a.size / 2, w: a.size, h: a.size });
    });
    G.pos[n.id] = p; G.boxes[n.id] = boxes;
  }

  V.layout = d => {
    const G = { pos: {}, boxes: {}, ann: {}, edges: {}, marks: {}, texts: {} };
    const free = d.nodes.filter(n => !n.on);
    free.forEach(n => placeAnnotations(G, n, { x: n.x, y: n.y }));

    const pairs = {};
    d.edges.forEach(e => (pairs[[e.from, e.to].sort().join('|')] ||= []).push(e));
    for (const group of Object.values(pairs)) {
      const plain = group.filter(e => !e.bend || e.from === e.to);
      group.forEach(e => {
        const A = G.pos[e.from], B = G.pos[e.to];
        let pts = [], side;
        if (e.from === e.to) {
          const k = plain.indexOf(e), top = A.y - G.boxes[e.from][0].h / 2, h = 46 + k * 40;
          for (let i = 0; i <= 120; i++) { const t = i / 120, u = 1 - t; pts.push({ x: u ** 3 * (A.x - 14) + 3 * u * u * t * (A.x - 50 - k * 14) + 3 * u * t * t * (A.x + 50 + k * 14) + t ** 3 * (A.x + 14), y: u ** 3 * top + 3 * u * u * t * (top - h * 1.33) + 3 * u * t * t * (top - h * 1.33) + t ** 3 * top }); }
          side = { x: 0, y: -1 };
          G.edges[e.id] = finish(pts.slice(5, 116), side, 'curve');
          return;
        }
        // One shared normal per pair, pointing up, so that parallel arrows fan out with the first one on top.
        const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        let nx = -(B.y - A.y) / L, ny = (B.x - A.x) / L;
        if (Math.abs(ny) > .05 ? ny > 0 : nx < 0) { nx = -nx; ny = -ny; }
        if (e.bend) {
          const M = { x: (A.x + B.x) / 2 + e.bend.x, y: (A.y + B.y) / 2 + e.bend.y };
          const C = { x: 2 * M.x - (A.x + B.x) / 2, y: 2 * M.y - (A.y + B.y) / 2 };
          for (let i = 0; i <= 160; i++) {
            const t = i / 160, u = 1 - t;
            if (e.corner) pts.push(t < .5 ? { x: A.x + (M.x - A.x) * t * 2, y: A.y + (M.y - A.y) * t * 2 } : { x: M.x + (B.x - M.x) * (t - .5) * 2, y: M.y + (B.y - M.y) * (t - .5) * 2 });
            else pts.push({ x: u * u * A.x + 2 * u * t * C.x + t * t * B.x, y: u * u * A.y + 2 * u * t * C.y + t * t * B.y });
          }
          const s = Math.sign(e.bend.x * nx + e.bend.y * ny) || 1;
          side = { x: nx * s, y: ny * s };
        } else {
          const k = plain.indexOf(e), m = plain.length, gap = m > 1 ? Math.min(40, 60 / (m - 1)) : 0, o = ((m - 1) / 2 - k) * gap;
          for (let i = 0; i <= 160; i++) { const t = i / 160; pts.push({ x: A.x + (B.x - A.x) * t + nx * o, y: A.y + (B.y - A.y) * t + ny * o }); }
          let s = Math.sign(o);
          if (!s) s = Math.abs(ny) > .25 ? (ny < 0 ? 1 : -1) : (nx > 0 ? 1 : -1); // a single arrow carries things above it
          side = { x: nx * s, y: ny * s };
        }
        const half = pts.length >> 1;
        let i0 = 0, i1 = pts.length - 1;
        for (let i = 0; i < half; i++) if (G.boxes[e.from].some(b => inBox(pts[i], b, 5))) i0 = i;
        for (let i = pts.length - 1; i > half; i--) if (G.boxes[e.to].some(b => inBox(pts[i], b, 5))) i1 = i;
        G.edges[e.id] = finish(pts.slice(i0, i1 + 1), side, e.bend ? (e.corner ? 'corner' : 'curve') : 'line', half - i0);
      });
    }

    // A text box is at least as tall as its text.
    d.texts.forEach(t => { const lines = wrap(t.text, t.size, t.w - 12, t.bold); G.texts[t.id] = { x: t.x, y: t.y, w: t.w, h: Math.max(t.h, Math.ceil(lines.length * t.size * 1.3 + 12)), lines }; });

    // ---------- What an arrow carries: its icons and its step number ----------
    // They stay together, close to their own arrow and near its middle. They slide towards one end, or change sides,
    // when that takes them away from another arrow or object that they could seem to belong to.
    // Anything that somebody moved by hand (it has a dx) stays where it was put.
    const beside = n => n.ann.reduce((s, a) => s + (a.dx == null ? a.size + 2 : 0), 0); // the row of annotations to its right
    const reach = n => { const h = n.size / 2, w = n.label ? measure(n.label, 13) / 2 + 2 : 0; return { l: Math.max(h, w), r: Math.max(h + beside(n), w), t: h, b: h + (n.label ? 19 : 0) }; };
    const ofBox = (o, p) => ({ x: p.x - o.l, y: p.y - o.t, w: o.l + o.r, h: o.t + o.b });
    const markBox = (p, w = 11) => ({ x: p.x - w, y: p.y - 8, w: 2 * w, h: 16 });
    const parts = pts => pts.slice(1).map((b, i) => [pts[i], b]);
    const loads = new Map(d.edges.map(e => [e.id, { e, g: G.edges[e.id], icons: [], fixed: [], marks: [], boxes: [], parts: parts(G.edges[e.id].pts.filter((_, i, a) => i % 10 === 0 || i === a.length - 1)) }]));
    for (const n of d.nodes) if (n.on) {
      const l = loads.get(n.on); if (!l) continue;
      if (n.dx == null) l.icons.push({ n, o: reach(n) });
      else { const c = l.g.at(.5), p = { x: c.x + n.dx, y: c.y + n.dy }; placeAnnotations(G, n, p); l.fixed.push(ofBox(reach(n), p)); }
    }
    const onThing = new Map();
    d.steps.forEach((st, i) => st.marks.forEach(m => {
      const l = loads.get(m.on);
      if (l) {
        const base = markAnchor(l);
        if (m.dx == null) l.marks.push({ m, base, w: i > 8 ? 15 : 11 });
        else { G.marks[m.id] = { base, x: base.x + m.dx, y: base.y + m.dy }; l.fixed.push(markBox(G.marks[m.id])); }
        return;
      }
      const n = d.nodes.find(q => q.id === m.on), p = G.pos[m.on]; if (!p) return;
      const k = d.steps.slice(0, i).filter(q => q.marks.some(w => w.on === m.on)).length;
      const base = { x: p.x - n.size / 2 - 13, y: p.y - n.size / 2 + 8 + k * 19 };
      G.marks[m.id] = { base, x: base.x + (m.dx || 0), y: base.y + (m.dy || 0) };
      if (m.dx == null) { if (!onThing.has(n)) onThing.set(n, []); onThing.get(n).push(G.marks[m.id]); }
    }));
    // A number on an object goes to its upper left, or to another corner if an arrow or something else is in the way.
    for (const [n, list] of onThing) {
      const p = G.pos[n.id], h = n.size / 2, side = h + 13, up = -h + 8, low = h - 8 - (list.length - 1) * 19, first = list[0];
      const things = free.flatMap(q => G.boxes[q.id]), lines = [...loads.values()].flatMap(l => l.parts).filter(([a, b]) => boxGap(span(a, b), { x: p.x - side - 20, y: p.y - side - 20, w: 2 * side + 40, h: 2 * side + 40 }) === 0);
      let best = 0, least = Infinity, spots = [[first.x, first.y], [p.x + side, p.y + up], [p.x - side, p.y + low], [p.x + side, p.y + low], [p.x, p.y - h - 12 - (list.length - 1) * 19]];
      spots.forEach(([x, y], i) => {
        const b = { x: x - 11, y: y - 8, w: 22, h: 16 + (list.length - 1) * 19 }; let v = i * 4, m = 6;
        for (const q of things) if (!boxGap(b, q)) v += 60;
        for (const [a, z] of lines) m = Math.min(m, segGap(b, a, z)); v += (6 - m) * 6 + (m ? 0 : 40);
        if (v < least) { least = v; best = i; }
      });
      list.forEach((q, i) => { q.x = spots[best][0]; q.y = spots[best][1] + i * 19; });
    }

    // A number that somebody moved is measured from this point near the start of the arrow. Saved diagrams depend on it, so it must not change.
    function markAnchor({ e, g }) {
      const cargo = d.nodes.filter(n => n.on === e.id), width = cargo.reduce((s, n) => s + n.size + beside(n) + 8, -8), c = g.at(.5), s = g.sideAt(.5);
      const dist = Math.abs(s.x) * width / 2 + Math.abs(s.y) * Math.max(0, ...cargo.map(n => n.size)) / 2 + 9, boxes = [];
      let x = c.x + s.x * dist - width / 2;
      for (const n of cargo) { const p = n.dx == null ? { x: x + n.size / 2, y: c.y + s.y * dist } : { x: c.x + n.dx, y: c.y + n.dy }; x += n.size + beside(n) + 8; placeAnnotations({ pos: {}, boxes: { [n.id]: 0 }, ann: {} }, n, p, boxes); }
      const t = Math.min(.42, Math.max(.12, 20 / g.len)), p = g.at(t), q = g.sideAt(t), spot = k => ({ x: p.x + q.x * k, y: p.y + q.y * k });
      const hits = q => boxes.some(b => q.x + 11 > b.x && q.x - 11 < b.x + b.w && q.y + 8 > b.y && q.y - 8 < b.y + b.h);
      return hits(spot(14)) && !hits(spot(-14)) ? spot(-14) : spot(14);
    }

    const objects = [...free.flatMap(n => G.boxes[n.id])], writing = [...Object.values(G.texts), ...d.containers.filter(c => c.label).map(c => ({ x: c.x + 10, y: c.y + 6, w: measure(c.label, 14, true), h: 16 })), ...d.steps.flatMap(s => s.marks).filter(m => !loads.has(m.on) && G.marks[m.id]).map(m => markBox(G.marks[m.id]))];
    const frames = d.containers.flatMap(c => parts([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([x, y]) => ({ x: c.x + c.w * x, y: c.y + c.h * y }))));

    function settle(l) {
      const { g, icons } = l, len = g.len, mid = g.at(.5), F = 170;
      if (!icons.length && !l.marks.length) return;
      // Only what is near this arrow matters.
      const xs = g.pts.map(p => p.x), ys = g.pts.map(p => p.y), area = { x: Math.min(...xs) - F, y: Math.min(...ys) - F }; area.w = Math.max(...xs) + F - area.x; area.h = Math.max(...ys) + F - area.y;
      const close = b => !boxGap(area, b), others = [...loads.values()].filter(o => o !== l);
      const lines = others.flatMap(o => o.parts).filter(([a, b]) => close(span(a, b))), solid = objects.filter(close), text = writing.filter(close), rim = frames.filter(([a, b]) => close(span(a, b)));
      const strange = others.flatMap(o => [...o.boxes, ...o.fixed]).filter(close);
      const short = (gap, want) => Math.max(0, want - gap);
      // How bad it is to have something at b. "stop" is the most that is still worth counting.
      const badness = (b, stop) => {
        let v = 0, m = 26; for (const q of solid) m = Math.min(m, boxGap(b, q)); v += short(m, 26) * 2 + (m ? 0 : 150);
        m = 30; for (const q of strange) m = Math.min(m, boxGap(b, q)); v += short(m, 30) * 1.5 + (m ? 0 : 150);
        m = 8; for (const q of text) m = Math.min(m, boxGap(b, q)); v += short(m, 8) * 6 + (m ? 0 : 60);
        m = 8; for (const [p, q] of rim) m = Math.min(m, segGap(b, p, q)); v += short(m, 8) * 3;
        if (v < stop) { m = 44; for (const [p, q] of lines) { m = Math.min(m, segGap(b, p, q)); if (!m) break; } v += short(m, 44) * 1.5 + (m ? 0 : 120); }
        return v;
      };
      // The spot for a box beside the line at distance u from its start. k is 1 for the usual side and -1 for the other one.
      const next = (o, u, k, gap) => {
        const t = Math.min(1, Math.max(0, u / len)), p = g.at(t), q = g.sideAt(t), W = (o.l + o.r) / 2, H = (o.t + o.b) / 2, far = (Math.abs(q.x) * W + Math.abs(q.y) * H + gap) * k;
        return { x: p.x + q.x * far - (o.r - o.l) / 2, y: p.y + q.y * far - (o.b - o.t) / 2 };
      };
      const a = g.pts[0], z = g.pts.at(-1), back = Math.abs(z.x - a.x) > len * .2 ? z.x < a.x : z.y < a.y;
      const sum = f => icons.reduce((s, c) => s + f(c.o), 0), top = f => Math.max(0, ...icons.map(c => f(c.o)));
      const whole = icons.length && { l: 0, r: sum(o => o.l + o.r) + 8 * (icons.length - 1), t: top(o => o.t), b: top(o => o.b) };
      whole && (whole.l = whole.r = whole.r / 2);
      const row = (u, k) => { const c = next(whole, u, k, 9); let x = c.x - whole.l; return icons.map(({ o }) => { const p = { x: x + o.l, y: c.y }; x += o.l + o.r + 8; return p; }); };
      const along = (u, k, both) => {
        const run = from => {
          const last = [], t = [from, from];
          const at = icons.map(({ o }, i) => { const s = both && i % 2 ? 1 : 0; for (;; t[s] += 3) { const p = next(o, back ? len - t[s] : t[s], s ? -k : k, 9), b = ofBox(o, p); if (!last[s] || boxGap(b, last[s]) >= 7 || t[s] > len) { last[s] = b; return p; } } });
          return { at, end: Math.max(...t) };
        };
        const first = run(0).end, start = (back ? len - u : u) - first / 2;
        return start < 0 || start + first > len ? null : run(start).at;
      };
      const M = l.marks.reduce((s, m) => s + m.w, 0), num = l.marks.length && { l: M, r: M, t: 8, b: 8 };
      const offs = [0]; for (let o = 12; o < len * .42; o += 12) offs.push(o, -o);
      const plans = [];
      for (const o of offs) for (const k of [1, -1]) {
        const start = Math.abs(o) * .22 + (k < 0 ? 16 : 0);
        if (!icons.length) plans.push([start, o, k, 0]);
        else { plans.push([start, o, k, 1]); if (Math.abs(g.sideAt(.5).x) > .12 || g.kind !== 'line') { plans.push([start + 1, o, k, 2]); if (icons.length > 1) plans.push([start + 45, o, k, 3]); } }
      }
      let best = null, low = Infinity;
      for (const [start, o, k, how] of plans.sort((p, q) => p[0] - q[0])) {
        if (start >= low) break;
        const u = len / 2 + o, at = how === 0 ? [] : how === 1 ? row(u, k) : along(u, k, how === 3); if (!at) continue;
        const boxes = at.map((p, i) => ofBox(icons[i].o, p)); let v = start;
        if (how === 1) { let far = 0; for (const b of boxes) { let m = 99; for (const [p, q] of l.parts) m = Math.min(m, segGap(b, p, q)); far = Math.max(far, m); if (!m) v += 60; } v += short(-far, -16) * 2; }
        for (const b of [...boxes]) { for (const f of l.fixed) if (!boxGap(b, f)) v += 120; if (v < low) v += badness(b, low); }
        if (v >= low) continue;
        if (!num) { low = v; best = { at }; continue; }
        // The number goes right beside the icons, on the side where the arrow starts if it can, or across the line from them.
        const own = [...boxes, ...l.fixed], spots = [];
        if (!own.length) spots.push([0, u, k]);
        else {
          const hub = own.map(b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })).reduce((s, p) => ({ x: s.x + p.x / own.length, y: s.y + p.y / own.length }), { x: 0, y: 0 });
          const from = boxes.length ? u : l.parts.length && nearest(g, hub) * len;
          for (const dir of [-1, 1]) for (const side of [k, -k]) for (let t = from; t > 8 && t < len - 8; t += dir * 4) if (own.every(b => boxGap(ofBox(num, next(num, t, side, 5)), b) >= 5)) { spots.push([(dir > 0 ? 4 : 0) + (side === k ? 0 : 14), t, side]); break; }
        }
        for (const [extra, t, side] of spots) {
          const p = next(num, t, side, 5), b = ofBox(num, p), gap = own.length ? Math.min(...own.map(q => boxGap(b, q))) : 0, w = v + extra + Math.max(0, gap - 8) + (own.length ? Math.abs((t + u) / 2 - len / 2) * .12 : 0);
          if (w >= low) continue;
          const c = w + badness(b, low); if (c < low) { low = c; best = { at, number: p }; }
        }
        if (!spots.length && v + 200 < low) { low = v + 200; best = { at, number: next(num, 14, -k, 5) }; }
      }
      best ||= { at: icons.length ? row(len / 2, 1) : [], number: num && next(num, len / 2, -1, 5) };
      icons.forEach((c, i) => placeAnnotations(G, c.n, best.at[i]));
      l.boxes = icons.map((c, i) => ofBox(c.o, best.at[i]));
      if (num) { let x = best.number.x - M; for (const m of l.marks) { G.marks[m.m.id] = { x: x + m.w, y: best.number.y, base: m.base }; x += 2 * m.w; } l.boxes.push(ofBox(num, best.number)); }
    }
    // The first time round, the later arrows have nothing on them yet, so everything is placed twice.
    if (d.edges.length > 1) for (const l of loads.values()) settle(l);
    for (const l of loads.values()) settle(l);

    const all = [...Object.values(G.texts), ...Object.values(G.boxes).flat(), ...d.containers, ...Object.values(G.marks).map(m => ({ x: m.x - 12, y: m.y - 10, w: 24, h: 20 })), ...Object.values(G.edges).flatMap(g => g.pts.map(p => ({ x: p.x, y: p.y, w: 0, h: 0 })))];
    if (all.length) {
      const x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y));
      G.bbox = { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x, h: Math.max(...all.map(b => b.y + b.h)) - y };
    } else G.bbox = { x: 0, y: 0, w: 0, h: 0 };
    return G;
  };

  function finish(pts, side, kind, mid) {
    if (pts.length < 2) pts = [pts[0], { x: pts[0].x + 1, y: pts[0].y }];
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const len = acc.at(-1) || 1;
    const idx = t => { const want = t * len; let i = 1; while (i < pts.length - 1 && acc[i] < want) i++; return i; };
    return {
      pts, len, kind, mid,
      at(t) { const i = idx(t), f = (t * len - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1); return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }; },
      sideAt(t) {
        const i = idx(t), a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        let x = -(b.y - a.y) / L, y = (b.x - a.x) / L;
        if (x * side.x + y * side.y < 0) { x = -x; y = -y; }
        return { x, y };
      },
    };
  }

  // The letters in the CIA triangle are drawn as shapes, 100 units high, so they look the same on every computer and in every
  // export. The I has bars, because a plain one looks like a line when it is alone.
  const ROUND = [...Array(48).keys()].map(i => [50 + 50 * Math.cos(i * Math.PI / 24), 50 + 50 * Math.sin(i * Math.PI / 24)]);
  const LETTERS = { // width, shape, and the points that reach furthest out
    C: [90, 'M90.5 20.6A50 50 0 1 0 90.5 79.4L73.5 67A29 29 0 1 1 73.5 33Z', ROUND],
    I: [58, 'M0 0H58V18H39V82H58V100H0V82H19V18H0Z', [[0, 0], [58, 0], [58, 100], [0, 100]]],
    A: [100, 'M38 0H62L100 100H77.5L70 78H30L22.5 100H0ZM50 21L36 61H64Z', [[38, 0], [62, 0], [100, 100], [0, 100]]],
  };
  // The white inside of the triangle: its left, right and bottom sides, as the direction each one faces and its length. It depends on the drawing in icons.js.
  const WHITE = { size: 32, x: 16, y: 20.66, r: 7.38, sides: [[-.879, -.477, 26], [.879, -.477, 26], [0, 1, 24.8]] };
  // Makes the letters as large as fits and puts them at the same distance from all three sides.
  const triangle = (text, x, y, size, col) => {
    const gap = 1.9, most = .098; let at = 0; // the distance to keep from the sides, and the largest scale
    const put = [...text].map(c => { const o = { c, at }; at += LETTERS[c][0] + 13; return o; });
    const far = WHITE.sides.map(([a, b]) => Math.max(...put.flatMap(o => LETTERS[o.c][2].map(([u, v]) => a * (u + o.at) + b * v))));
    const round = WHITE.sides.reduce((s, q) => s + q[2], 0), k = Math.min(most, (WHITE.r - gap) * round / WHITE.sides.reduce((s, q, i) => s + q[2] * far[i], 0));
    const left = WHITE.r - k * WHITE.sides.reduce((s, q, i) => s + q[2] * far[i], 0) / round; // what is really left on each side
    const X = WHITE.x + k * (far[0] - far[1]) / (2 * WHITE.sides[1][0]), Y = WHITE.y + WHITE.r - left - k * far[2], z = size / WHITE.size, r = v => Math.round(v * 1e4) / 1e4;
    return `<g transform="translate(${r(x - size / 2 + X * z)} ${r(y - size / 2 + Y * z)}) scale(${r(k * z)})" fill="${col}">${put.map(o => `<g transform="translate(${o.at} 0)"><path d="${LETTERS[o.c][1]}" fill-rule="evenodd"/></g>`).join('')}</g>`;
  };

  // One icon, centred on x, y.
  V.glyph = (d, key, x, y, size, color, text) => {
    const ic = V.icon(d, key), col = esc(color || INK);
    let body;
    if (ic.img) body = `<image href="${esc(ic.img)}" x="${r1(x - size / 2)}" y="${r1(y - size / 2)}" width="${r1(size)}" height="${r1(size)}"/>`;
    else {
      const k = size / ic.vb, t = `translate(${r1(x - size / 2)} ${r1(y - size / 2)}) scale(${Math.round(k * 1e4) / 1e4})`;
      body = ic.strokes ? `<g transform="${t}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ic.strokes.map(p => `<path d="${esc(p)}"/>`).join('')}</g>`
        : `<g transform="${t}" fill="${col}">${ic.paths.map(p => `<path d="${p[0]}"${p[1] ? ' fill-rule="evenodd"' : ''}/>`).join('')}</g>`;
    }
    const spot = V.TEXT_SPOT[key];
    if (text && key === 'cia-triangle' && /^[CIA]+$/.test(text)) body += triangle(text.slice(0, 3), x, y, size, col);
    else if (text && spot) {
      const fs = Math.min(size * .27, 10 * spot[2] * size / measure(text, 10, true));
      body += `<text x="${r1(x + (spot[0] - .5) * size)}" y="${r1(y + (spot[1] - .5) * size + fs * .35)}" font-size="${r1(fs)}" font-weight="bold" text-anchor="middle" fill="${col}">${esc(text)}</text>`;
    }
    return body;
  };

  const head = (p, q, col) => {
    const L = Math.hypot(p.x - q.x, p.y - q.y) || 1, ux = (p.x - q.x) / L, uy = (p.y - q.y) / L;
    const bx = p.x - ux * 11, by = p.y - uy * 11;
    return `<path d="M${r1(p.x)} ${r1(p.y)}L${r1(bx - uy * 5)} ${r1(by + ux * 5)}L${r1(bx + uy * 5)} ${r1(by - ux * 5)}Z" fill="${col}"/>`;
  };

  V.scene = (d, G) => {
    let o = '';
    // Larger containers go first, so that a container inside another one can still be clicked.
    for (const c of [...d.containers].sort((a, b) => b.w * b.h - a.w * a.h)) {
      const box = `x="${r1(c.x)}" y="${r1(c.y)}" width="${r1(c.w)}" height="${r1(c.h)}"`;
      o += `<g data-id="${esc(c.id)}"><rect class="in" ${box} fill="#fff" fill-opacity="0"/><rect class="hit rim" ${box} fill="none" stroke="#000" stroke-opacity="0" stroke-width="18"/><rect x="${r1(c.x)}" y="${r1(c.y)}" width="${r1(c.w)}" height="${r1(c.h)}" fill="none" stroke="${INK}" stroke-width="1.5"${c.dash ? ' stroke-dasharray="7 5"' : ''}/>`;
      if (c.label) o += `<text x="${r1(c.x + 10)}" y="${r1(c.y + 19)}" font-size="14" font-weight="bold" fill="${INK}">${esc(c.label)}</text>`;
      o += '</g>';
    }
    for (const e of d.edges) {
      const g = G.edges[e.id], col = esc(e.color || INK), P = g.pts, n = P.length;
      const back = i => P[Math.max(0, Math.min(n - 1, i))];
      const near = Math.max(1, Math.ceil(n * 11 / g.len));
      let line = g.kind === 'line' ? [P[0], P[n - 1]] : P.filter((_, i) => i % 3 === 0 || i === n - 1 || (g.kind === 'corner' && i === g.mid));
      line = line.map(p => ({ ...p }));
      const trim = (list, a, b) => { const L = Math.hypot(a.x - b.x, a.y - b.y) || 1; list.x -= (a.x - b.x) / L * 6; list.y -= (a.y - b.y) / L * 6; };
      if (g.len > 14) {
        if (g.kind !== 'line') line = line.filter((p, i) => i === 0 || i === line.length - 1 || (Math.hypot(p.x - P[n - 1].x, p.y - P[n - 1].y) > 7 && (!e.both || Math.hypot(p.x - P[0].x, p.y - P[0].y) > 7)));
        trim(line[line.length - 1], P[n - 1], back(n - 1 - near));
        if (e.both) trim(line[0], P[0], back(near));
      }
      const dd = 'M' + line.map(p => `${r1(p.x)} ${r1(p.y)}`).join('L');
      o += `<g data-id="${esc(e.id)}"><path class="hit" d="${dd}" fill="none" stroke="#000" stroke-opacity="0" stroke-width="16"/><path d="${dd}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"${e.dash ? ' stroke-dasharray="6 5"' : ''}/>`;
      o += head(P[n - 1], back(n - 1 - near), col) + (e.both ? head(P[0], back(near), col) : '') + '</g>';
    }
    for (const n of d.nodes) {
      const p = G.pos[n.id];
      o += `<g data-id="${esc(n.id)}"><rect class="hit" x="${r1(p.x - n.size / 2)}" y="${r1(p.y - n.size / 2)}" width="${r1(n.size)}" height="${r1(n.size)}" fill="#fff" fill-opacity="0"/>${V.glyph(d, n.icon, p.x, p.y, n.size, n.color, n.text)}`;
      if (n.label) o += `<text x="${r1(p.x)}" y="${r1(p.y + n.size / 2 + 15)}" font-size="13" text-anchor="middle" fill="${INK}">${esc(n.label)}</text>`;
      o += '</g>';
      for (const a of n.ann) { const q = G.ann[a.id]; o += `<g data-id="${esc(a.id)}"><rect class="hit" x="${r1(q.x - a.size / 2)}" y="${r1(q.y - a.size / 2)}" width="${r1(a.size)}" height="${r1(a.size)}" fill="#fff" fill-opacity="0"/>${V.glyph(d, a.icon, q.x, q.y, a.size, a.color, a.text)}</g>`; }
    }
    for (const t of d.texts) {
      const b = G.texts[t.id], ax = t.align === 'center' ? t.x + t.w / 2 : t.align === 'right' ? t.x + t.w - 6 : t.x + 6, an = { left: 'start', center: 'middle', right: 'end' }[t.align];
      o += `<g data-id="${esc(t.id)}"><rect class="hit" x="${r1(b.x)}" y="${r1(b.y)}" width="${r1(b.w)}" height="${r1(b.h)}" fill="#fff" fill-opacity="0"${t.border ? ` stroke="${esc(t.color || INK)}" stroke-width="1.5"` : ''}/>`;
      b.lines.forEach((l, i) => { if (l) o += `<text x="${r1(ax)}" y="${r1(t.y + 6 + t.size * (1.3 * i + 1))}" font-size="${t.size}"${t.bold ? ' font-weight="bold"' : ''} text-anchor="${an}" fill="${esc(t.color || INK)}">${esc(l)}</text>`; });
      o += '</g>';
    }
    d.steps.forEach((s, i) => s.marks.forEach(m => {
      const q = G.marks[m.id];
      o += `<g data-id="${esc(m.id)}"><rect class="hit" x="${r1(q.x - 11)}" y="${r1(q.y - 10)}" width="22" height="20" fill="#fff" fill-opacity="0"/><text x="${r1(q.x)}" y="${r1(q.y + 5.5)}" font-size="16" font-weight="bold" text-anchor="middle" fill="${INK}" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${i + 1}.</text></g>`;
    }));
    return o;
  };

  function wrap(text, size, width, bold, wide = measure) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (let w of para.split(/\s+/)) {
        while (wide(w, size, bold) > width && w.length > 1) { // break a word that is wider than the column
          let k = w.length; while (k > 1 && wide(w.slice(0, k), size, bold) > width) k--;
          if (line) { out.push(line); line = ''; }
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        const next = line ? line + ' ' + w : w;
        if (wide(next, size, bold) > width) { out.push(line); line = w; } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  V.wrap = wrap;

  V.stamp = d => { const t = new Date(d.modified), z = n => String(n).padStart(2, '0'); return `VAPOR diagram ${d.id}   ${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())} ${z(t.getHours())}:${z(t.getMinutes())}`; };

  // A finished page: the write-up on the left, the diagram on the right, the description under it.
  V.page = (d, { writeup = true, embed = '' } = {}) => {
    const G = V.layout(d), pad = 26, M = 28, b = G.bbox;
    const w = Math.max(b.w + pad * 2, writeup ? 560 : 200, writeup ? 0 : measure(V.stamp(d), 11) + 4), h = Math.max(b.h + pad * 2, writeup ? 240 : 100);
    let o = '', left = 0, bottom, y = M;
    const text = (lines, x, size, lh, bold) => { for (const l of lines) { y += lh; o += `<text x="${x}" y="${r1(y)}" font-size="${size}"${bold ? ' font-weight="bold"' : ''} fill="${INK}">${esc(l)}</text>`; } };
    if (writeup) {
      left = 320;
      text(wrap(d.title || 'Untitled diagram', 26, left - 20, true), M, 26, 30, true);
      if (d.author) { y += 2; text(wrap(d.author, 14, left - 20), M, 14, 19); }
      y += 8;
      for (const [k, v] of [['Objective', d.objective], ['CIA violation', d.cia.map(c => V.CIA_NAMES[c]).join(', ')], ['Attack type', d.attackType]]) { y += 4; text([k], M, 13, 18, true); text(wrap(v || 'Not given', 15, left - 20), M, 15, 19); }
      y += 4; text(['Steps'], M, 13, 18, true);
      d.steps.forEach((s, i) => { const y0 = y; text(wrap(s.text || 'Not described', 15, left - 48), M + 28, 15, 19); o += `<text x="${M}" y="${r1(y0 + 19)}" font-size="15" font-weight="bold" fill="${INK}">${i + 1}.</text>`; y += 4; });
      bottom = y + 12;
    } else bottom = 0;
    const X = M + left, W = X + w + M;
    o += `<svg x="${X}" y="${M}" width="${r1(w)}" height="${r1(h)}" overflow="hidden"><g transform="translate(${r1((w - b.w) / 2 - b.x)} ${r1((h - b.h) / 2 - b.y)})">${V.scene(d, G)}</g></svg>`;
    if (writeup) o += `<rect x="${X}" y="${M}" width="${r1(w)}" height="${r1(h)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
    y = M + h;
    if (writeup) { y += 6; text(['Description'], X, 13, 18, true); text(wrap(d.description || 'Not given', 15, w), X, 15, 20); }
    const H = Math.max(y, bottom) + 40;
    o += `<text x="${r1(W - M)}" y="${r1(H - 14)}" font-size="11" text-anchor="end" fill="#555555" xml:space="preserve">${esc(V.stamp(d))}</text>`;
    return { w: Math.ceil(W), h: Math.ceil(H), svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W)}" height="${Math.ceil(H)}" viewBox="0 0 ${Math.ceil(W)} ${Math.ceil(H)}" font-family="${FONT}">${embed ? `<metadata id="vapor-data">${embed}</metadata>` : ''}<rect width="100%" height="100%" fill="#ffffff"/>${o}</svg>` };
  };
}
