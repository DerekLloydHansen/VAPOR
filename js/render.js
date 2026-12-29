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
  const SLOTS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  function placeAnnotations(G, n, p) {
    const boxes = [{ x: p.x - n.size / 2, y: p.y - n.size / 2, w: n.size, h: n.size }];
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

    // Icons on an arrow normally sit in a level row beside its middle. On a sloped or upright arrow a row would take
    // some of them far from the line, so there they follow the line instead, each one right next to it.
    const ground = free.flatMap(n => G.boxes[n.id]);
    d.edges.forEach(e => {
      const g = G.edges[e.id], cargo = d.nodes.filter(n => n.on === e.id); if (!cargo.length) return;
      const right = n => n.ann.reduce((s, a) => s + (a.dx == null ? a.size + 2 : 0), 0);
      const width = cargo.reduce((s, n) => s + n.size + right(n) + 8, -8);
      const tall = Math.max(0, ...cargo.map(n => n.size)), c = g.at(.5), s = g.sideAt(.5);
      const dist = Math.abs(s.x) * width / 2 + Math.abs(s.y) * tall / 2 + 9;
      let x = c.x + s.x * dist - width / 2;
      const row = new Map();
      cargo.forEach(n => { row.set(n, { x: x + n.size / 2, y: c.y + s.y * dist }); x += n.size + right(n) + 8; });

      const loose = cargo.filter(n => n.dx == null), hand = cargo.filter(n => n.dx != null);
      const box = (n, p) => ({ x: p.x - n.size / 2, y: p.y - n.size / 2, w: n.size + right(n), h: n.size });
      const solid = [...ground, ...hand.map(n => box(n, { x: c.x + n.dx, y: c.y + n.dy }))];
      const cost = at => {
        let far = 0, hits = 0;
        for (const n of loose) { const b = box(n, at.get(n)); let m = Infinity; for (const p of g.pts) m = Math.min(m, boxGap(b, { ...p, w: 0, h: 0 })); far = Math.max(far, m); hits += solid.filter(q => !boxGap(b, q)).length; }
        return Math.max(0, far - 24) + hits * 60;
      };
      // Puts each icon next to the line, going along it from "mid", which is a distance from its start.
      const along = (mid, flip) => {
        const a = g.pts[0], z = g.pts.at(-1), back = Math.abs(z.x - a.x) > g.len * .2 ? z.x < a.x : z.y < a.y;
        const run = from => {
          const at = new Map(), last = [null, null]; let t = [from, from];
          loose.forEach((n, i) => {
            const k = flip && i % 2 ? 1 : 0, w = n.size + right(n);
            for (;; t[k] += 3) {
              const u = Math.min(1, Math.max(0, (back ? g.len - t[k] : t[k]) / g.len)), p = g.at(u), q = g.sideAt(u), m = (Math.abs(q.x) * w / 2 + Math.abs(q.y) * n.size / 2 + 9) * (k ? -1 : 1);
              const o = { x: p.x + q.x * m - right(n) / 2, y: p.y + q.y * m }, b = box(n, o);
              if (!last[k] || boxGap(b, last[k]) >= 7 || t[k] > g.len) { last[k] = b; at.set(n, o); break; }
            }
          });
          return { at, end: Math.max(...t) };
        };
        const first = run(0), start = (back ? g.len - mid : mid) - first.end / 2;
        return start < 0 || start + first.end > g.len ? null : run(start).at;
      };
      let best = row, low = loose.length ? cost(row) : 0;
      if (low) for (const flip of loose.length > 1 ? [false, true] : [false]) for (const off of [0, 30, -30, 60, -60, 90, -90]) {
        const at = along(g.len / 2 + off, flip); if (!at) continue;
        const v = cost(at) + Math.abs(off) * .05 + (flip ? 12 : 0); if (v < low - 1) { low = v; best = at; }
      }
      cargo.forEach(n => placeAnnotations(G, n, n.dx == null ? best.get(n) : { x: c.x + n.dx, y: c.y + n.dy }));
    });

    // A step number goes near the start of its arrow, far enough from every icon to read as part of the arrow.
    const things = free.flatMap(n => G.boxes[n.id]);
    const parts = pts => pts.slice(1).map((b, i) => [pts[i], b]);
    const lines = d.edges.map(e => ({ id: e.id, gap: 18, parts: parts(G.edges[e.id].pts.filter((_, i, a) => i % 8 === 0 || i === a.length - 1)) }));
    for (const c of d.containers) lines.push({ gap: 15, parts: parts([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([x, y]) => ({ x: c.x + c.w * x, y: c.y + c.h * y }))) });
    const names = d.containers.filter(c => c.label).map(c => ({ x: c.x + 10, y: c.y + 6, w: measure(c.label, 14, true), h: 16 }));
    function numberSpot(on) {
      const g = G.edges[on], want = Math.min(64, g.len * .45), carried = [], others = [...names], spots = [];
      for (const n of d.nodes) if (n.on) (n.on === on ? carried : others).push(...G.boxes[n.id]);
      const placed = Object.values(G.marks).map(m => ({ x: m.x - 11, y: m.y - 8, w: 22, h: 16 }));
      for (let at = Math.min(12, want); at <= Math.max(want, g.len * .6); at += 4) for (const k of [14, -14]) spots.push([Math.abs(at - want) + (k < 0 ? 24 : 0), at / g.len, k]); // 14 is the side that the carried icons are on
      let best, low = Infinity;
      for (const [start, t, k] of spots.sort((a, b) => a[0] - b[0])) {
        if (start >= low) break;
        const p = g.at(t), s = g.sideAt(t), q = { x: p.x + s.x * k, y: p.y + s.y * k }, me = { x: q.x - 11, y: q.y - 8, w: 22, h: 16 };
        const near = (list, gap, cost) => { let m = gap; for (const b of list) m = Math.min(m, boxGap(me, b)); return cost * (gap - m); };
        let cost = start + near(things, 28, 5) + near(carried, 6, 20) + near(others, 10, 12) + near(placed, 6, 30);
        for (const l of lines) if (cost < low && l.id !== on) { let m = l.gap; for (const [a, b] of l.parts) m = Math.min(m, lineGap(q, a, b)); cost += 10 * (l.gap - m); }
        if (cost < low) { low = cost; best = q; }
      }
      return best;
    }
    d.steps.forEach((st, i) => {
      st.marks.forEach(m => {
        let base, auto;
        if (G.edges[m.on]) {
          // A number that somebody moved is measured from this fixed point near the start of the arrow.
          const g = G.edges[m.on], t = Math.min(.42, Math.max(.12, 20 / g.len)), p = g.at(t), s = g.sideAt(t);
          // The number sits on the same side as the icons on the arrow, unless they need the space.
          const spot = k => ({ x: p.x + s.x * k, y: p.y + s.y * k }), hits = q => d.nodes.filter(n => n.on === m.on).some(n => G.boxes[n.id].some(b => q.x + 11 > b.x && q.x - 11 < b.x + b.w && q.y + 8 > b.y && q.y - 8 < b.y + b.h));
          base = hits(spot(14)) && !hits(spot(-14)) ? spot(-14) : spot(14);
          if (m.dx == null) auto = numberSpot(m.on);
        } else {
          const n = d.nodes.find(q => q.id === m.on), p = G.pos[m.on];
          const k = d.steps.slice(0, i).filter(q => q.marks.some(w => w.on === m.on)).length;
          base = { x: p.x - n.size / 2 - 13, y: p.y - n.size / 2 + 8 + k * 19 };
        }
        G.marks[m.id] = auto || { x: base.x + (m.dx || 0), y: base.y + (m.dy || 0) };
        G.marks[m.id].base = base;
      });
    });

    // A text box is at least as tall as its text.
    d.texts.forEach(t => { const lines = wrap(t.text, t.size, t.w - 12, t.bold); G.texts[t.id] = { x: t.x, y: t.y, w: t.w, h: Math.max(t.h, Math.ceil(lines.length * t.size * 1.3 + 12)), lines }; });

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
    if (text && spot) {
      const fs = Math.min(size * (key === 'cia-triangle' ? .36 : .27), 10 * spot[2] * size / measure(text, 10, true));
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
