// The portrait PDF: lays the write-up and the diagram out on letter pages, then turns those pages into a PDF file.
window.VAPOR = window.VAPOR || {};
{
  const V = VAPOR, esc = V.esc, n2 = v => String(Math.round(v * 100) / 100), INK = '#111111', SOFT = '#555555';
  const W = 612, H = 792, M = 54, CW = W - 2 * M, END = H - 60;

  // ---------- Letters ----------
  // The PDF uses the built-in Helvetica fonts, which hold the Windows-1252 letters. These are their widths, from the space on.
  const WIDTHS = [
    '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 0 556 0 222 556 333 1000 556 556 333 1000 667 333 1000 0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 0 737 552 400 549 333 333 333 576 537 333 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 549 611 556 556 556 556 500 556 500',
    '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 0 556 0 278 556 500 1000 556 556 333 1000 667 333 1000 0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 0 737 552 400 549 333 333 333 576 556 333 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 549 611 611 611 611 611 556 611 556',
  ].map(t => t.split(' ').map(Number));
  const HIGH = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';
  const code = ch => { const c = ch.codePointAt(0); if (c >= 32 && c < 127 || c >= 160 && c < 256) return c; const i = ch === '\0' ? -1 : HIGH.indexOf(ch); return i < 0 ? 0 : 128 + i; };
  const plain = s => String(s).replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200d\u2060\ufeff]/g, c => /\s/.test(c) ? ' ' : '');
  const known = s => [...s].every(code);
  const ctx = document.createElement('canvas').getContext('2d');
  const FONT = 'Arial, Helvetica, sans-serif';
  const measure = (s, size, bold) => {
    s = plain(s);
    if (known(s)) { let w = 0; for (const ch of s) w += WIDTHS[bold ? 1 : 0][code(ch) - 32]; return w * size / 1000; }
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; return ctx.measureText(s).width;
  };

  // ---------- Pages, as SVG ----------
  // If a slightly smaller diagram saves the second page, it is drawn smaller.
  V.portrait = d => {
    const usual = pagesFor(d, 400);
    if (usual.length === 2) for (const most of [370, 340, 310, 280, 250]) { const p = pagesFor(d, most); if (p.length === 1) return p; }
    return usual;
  };
  function pagesFor(d, limit) {
    const pages = []; let o = '', y = M;
    const flush = () => { pages.push(o); o = ''; y = M; };
    const room = h => { if (y + h > END && y > M) flush(); };
    const put = (t, x, size, bold, color = INK) => { o += `<text x="${n2(x)}" y="${n2(y)}" font-size="${size}"${bold ? ' font-weight="bold"' : ''} fill="${color}">${esc(plain(t))}</text>`; };
    const lines = (t, x, w, size, lh, bold, color) => { for (const l of V.wrap(t, size, w, bold, measure)) { room(lh); y += lh; if (l) put(l, x, size, bold, color); } };
    const rule = (c = '#cccccc', t = .75) => { o += `<rect x="${M}" y="${n2(y)}" width="${CW}" height="${t}" fill="${c}"/>`; };
    const heading = t => { room(60); y += 28; put(t, M, 14, true); y += 4; };

    y -= 8;
    lines(d.title || 'Untitled diagram', M, CW, 24, 29, true);
    if (d.author.trim()) { y += 5; lines(d.author, M, CW, 12, 16, false, SOFT); }
    y += 14; rule(INK, 1.5); y += 4;
    const facts = [['Objective', d.objective], [d.cia.length === 1 ? 'CIA violation' : 'CIA violations', d.cia.map(c => V.CIA_NAMES[c]).join(', ')], ['Attack type', d.attackType]];
    facts.forEach(([k, v], i) => {
      room(26); if (i) rule(); y += 5;
      const top = y; y += 15; put(k, M, 11.5, true); y = top;
      lines(v.trim() || 'Not given', M + 116, CW - 116, 11.5, 15, false, v.trim() ? INK : SOFT); y += 7;
    });
    rule(); y += 16;

    // The diagram fills the width of the page, but never grows past its own size. It takes about half of the page at most, unless it is so tall that it needs a page of its own.
    const G = V.layout(d), b = G.bbox, pad = 16;
    const fit = h => Math.min((CW - 2 * pad) / Math.max(b.w, 1), (h - 2 * pad) / Math.max(b.h, 1), 1);
    const full = fit(limit) < .5 && fit(END - M) > fit(limit) * 1.2 ? END - M : limit;
    let most = Math.min(full, END - y);
    if (fit(most) < fit(full) * .8) { flush(); most = full; }
    const k = fit(most), h = Math.max(b.h * k + 2 * pad, 90);
    o += `<svg x="${M}" y="${n2(y)}" width="${CW}" height="${n2(h)}" overflow="hidden"><g transform="translate(${n2(CW / 2 - (b.x + b.w / 2) * k)} ${n2(h / 2 - (b.y + b.h / 2) * k)}) scale(${Math.round(k * 1e4) / 1e4})">${V.scene(d, G)}</g></svg>`;
    o += `<rect x="${M}" y="${n2(y)}" width="${CW}" height="${n2(h)}" fill="none" stroke="${INK}" stroke-width="1"/>`;
    y += h;

    heading('Steps');
    if (!d.steps.length) lines('Not given', M, CW, 11.5, 16, false, SOFT);
    d.steps.forEach((s, i) => { room(20); y += 3; const p = pages.length, top = y; y += 16; put(`${i + 1}.`, M, 11.5, true); if (p === pages.length) y = top; lines(s.text.trim() || 'Not described', M + 24, CW - 24, 11.5, 16, false, s.text.trim() ? INK : SOFT); });
    heading('Description');
    lines(d.description.trim() || 'Not given', M, CW, 11.5, 16, false, d.description.trim() ? INK : SOFT);
    flush();

    return pages.map((p, i) => {
      const foot = (x, t, a) => `<text x="${x}" y="${H - 30}" font-size="9" text-anchor="${a}" fill="${SOFT}" xml:space="preserve">${esc(t)}</text>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}"><rect width="${W}" height="${H}" fill="#ffffff"/>${p}${pages.length > 1 ? foot(M, `Page ${i + 1} of ${pages.length}`, 'start') : ''}${foot(W - M, V.stamp(d), 'end')}</svg>`;
    });
  }

  // ---------- SVG to PDF drawing commands ----------
  // Rewrites a path so that it only uses moves, lines, curves and closes.
  function path(dd) {
    const out = [], re = /([a-zA-Z])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g; let at = 0;
    const skip = () => { while (at < dd.length && /[\s,]/.test(dd[at])) at++; };
    const num = () => { skip(); re.lastIndex = at; const m = re.exec(dd); if (!m || m.index !== at || m[1]) throw new Error('bad path'); at = re.lastIndex; return +m[2]; };
    const flag = () => { skip(); return +dd[at++]; };
    const more = () => { skip(); return at < dd.length && /[-+.\d]/.test(dd[at]); };
    let x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, last = '';
    const line = (a, b) => { x = a; y = b; out.push(`${n2(x)} ${n2(y)} l`); };
    const curve = (a, b, c, d, e, f) => { out.push(`${n2(a)} ${n2(b)} ${n2(c)} ${n2(d)} ${n2(e)} ${n2(f)} c`); cx = c; cy = d; x = e; y = f; };
    const quad = (a, b, e, f) => { curve(x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, e + (a - e) * 2 / 3, f + (b - f) * 2 / 3, e, f); cx = a; cy = b; };
    for (skip(); at < dd.length; skip()) {
      let c = dd[at++]; if (!/[a-z]/i.test(c)) throw new Error('bad path');
      const up = c.toUpperCase();
      if (up === 'Z') { out.push('h'); x = sx; y = sy; last = up; continue; }
      let first = true;
      do {
        const r = c !== up, ox = r ? x : 0, oy = r ? y : 0;
        if (up === 'M') { const a = ox + num(), b = oy + num(); if (first) { x = sx = a; y = sy = b; out.push(`${n2(x)} ${n2(y)} m`); } else line(a, b); }
        else if (up === 'L') { const a = ox + num(); line(a, oy + num()); }
        else if (up === 'H') line(ox + num(), y);
        else if (up === 'V') line(x, oy + num());
        else if (up === 'C') { const v = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()]; curve(...v); }
        else if (up === 'S') { const s = last === 'C' || last === 'S', a = s ? 2 * x - cx : x, b = s ? 2 * y - cy : y; curve(a, b, ox + num(), oy + num(), ox + num(), oy + num()); }
        else if (up === 'Q') { const v = [ox + num(), oy + num(), ox + num(), oy + num()]; quad(...v); }
        else if (up === 'T') { const s = last === 'Q' || last === 'T', a = s ? 2 * x - cx : x, b = s ? 2 * y - cy : y; quad(a, b, ox + num(), oy + num()); }
        else if (up === 'A') { const rx = num(), ry = num(), turn = num(), big = flag(), sweep = flag(), a = ox + num(), b = oy + num(); arc(rx, ry, turn, big, sweep, a, b); }
        else throw new Error('bad path');
        first = false; last = up;
      } while (more());
    }
    return out.join('\n');

    function arc(rx, ry, turn, big, sweep, ex, ey) {
      rx = Math.abs(rx); ry = Math.abs(ry);
      if (x === ex && y === ey) return;
      if (!rx || !ry) { line(ex, ey); return; }
      const f = turn * Math.PI / 180, co = Math.cos(f), si = Math.sin(f), px = co * (x - ex) / 2 + si * (y - ey) / 2, py = -si * (x - ex) / 2 + co * (y - ey) / 2;
      const grow = Math.sqrt(Math.max(1, px * px / (rx * rx) + py * py / (ry * ry))); rx *= grow; ry *= grow;
      const u = rx * rx * py * py + ry * ry * px * px, q = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - u) / u));
      const mx = q * rx * py / ry, my = -q * ry * px / rx, ox = co * mx - si * my + (x + ex) / 2, oy = si * mx + co * my + (y + ey) / 2;
      const t1 = Math.atan2((py - my) / ry, (px - mx) / rx); let dt = Math.atan2((-py - my) / ry, (-px - mx) / rx) - t1;
      if (sweep && dt < 0) dt += 2 * Math.PI; if (!sweep && dt > 0) dt -= 2 * Math.PI;
      const n = Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9) || 1, s = dt / n, k = 4 / 3 * Math.tan(s / 4);
      const on = (a, b) => [ox + rx * a * co - ry * b * si, oy + rx * a * si + ry * b * co];
      for (let i = 0; i < n; i++) {
        const a = t1 + i * s, b = a + s, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        curve(...on(ca - k * sa, sa + k * ca), ...on(cb + k * sb, sb - k * cb), ...(i === n - 1 ? [ex, ey] : on(cb, sb)));
      }
    }
  }

  const rgb = c => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c); const h = !m ? '000000' : m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]; return [0, 2, 4].map(i => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(' '); };

  // Turns one page into drawing commands. Pictures are collected in "pics".
  async function draw(svg, pics) {
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, out = [`1 0 0 -1 0 ${H} cm`];
    if (root.nodeName !== 'svg') throw new Error('The PDF could not be made.');
    const picture = async (key, make, x, y, w, h) => { if (!pics.has(key)) pics.set(key, { name: `P${pics.size + 1}`, ...await make() }); out.push(`q ${n2(w)} 0 0 ${n2(-h)} ${n2(x)} ${n2(y + h)} cm /${pics.get(key).name} Do Q`); };
    async function walk(el, up) {
      const s = { ...up }, get = (k, or) => el.getAttribute(k) ?? or, num = (k, or = 0) => parseFloat(get(k, or)) || 0;
      for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'fill-rule', 'fill-opacity', 'stroke-opacity']) s[k] = get(k, s[k]);
      const fill = s.fill !== 'none' && s['fill-opacity'] !== '0', line = s.stroke !== 'none' && s['stroke-opacity'] !== '0', tag = el.nodeName;
      const pen = () => { if (line) out.push(`${rgb(s.stroke)} RG ${n2(+s['stroke-width'])} w ${{ round: 1, square: 2 }[s['stroke-linecap']] || 0} J ${{ round: 1, bevel: 2 }[s['stroke-linejoin']] || 0} j [${s['stroke-dasharray'] === 'none' ? '' : s['stroke-dasharray']}] 0 d`); if (fill) out.push(`${rgb(s.fill)} rg`); };
      const paint = () => { const even = s['fill-rule'] === 'evenodd' ? '*' : ''; out.push(fill && line ? 'B' + even : fill ? 'f' + even : 'S'); };
      if (tag === 'g' || tag === 'svg') {
        out.push('q');
        if (tag === 'svg' && el !== root) out.push(`1 0 0 1 ${n2(num('x'))} ${n2(num('y'))} cm 0 0 ${n2(num('width'))} ${n2(num('height'))} re W n`);
        for (const [, fn, v] of get('transform', '').matchAll(/(\w+)\(([^)]*)\)/g)) { const [a, b] = v.split(/[\s,]+/).map(Number); out.push(fn === 'translate' ? `1 0 0 1 ${n2(a)} ${n2(b || 0)} cm` : `${a} 0 0 ${b ?? a} 0 0 cm`); }
        for (const c of el.children) await walk(c, s);
        out.push('Q');
      } else if (tag === 'rect') { if (fill || line) { pen(); out.push(`${n2(num('x'))} ${n2(num('y'))} ${n2(num('width'))} ${n2(num('height'))} re`); paint(); } }
      else if (tag === 'path') { if (fill || line) { pen(); out.push(path(get('d', ''))); paint(); } }
      else if (tag === 'image') { const src = get('href', ''); await picture(src, () => pixels(src), num('x'), num('y'), num('width'), num('height')); }
      else if (tag === 'text') {
        const t = plain(el.textContent), size = num('font-size', 12), bold = get('font-weight') === 'bold', w = measure(t, size, bold);
        const x = num('x') - w * ({ middle: .5, end: 1 }[get('text-anchor')] || 0), y = num('y');
        if (!t.trim()) return;
        if (known(t)) {
          const show = `BT /${bold ? 'F2' : 'F1'} ${n2(size)} Tf 1 0 0 -1 ${n2(x)} ${n2(y)} Tm`, hex = `<${[...t].map(c => code(c).toString(16).padStart(2, '0')).join('')}> Tj ET`;
          if (line) out.push(`${rgb(s.stroke)} RG ${n2(+s['stroke-width'])} w 1 j 1 J [] 0 d ${show} 1 Tr ${hex}`); // the white edge around step numbers
          out.push(`${rgb(s.fill)} rg ${show} 0 Tr ${hex}`);
        } else await picture(`${t}|${size}|${bold}|${s.fill}`, () => letters(t, size, bold, s.fill, w), x, y - size * 1.1, w + size * .2, size * 1.5); // letters that Helvetica does not have
      }
    }
    await walk(root, { fill: '#000000', stroke: 'none', 'stroke-width': '1', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-dasharray': 'none', 'fill-rule': 'nonzero', 'fill-opacity': '1', 'stroke-opacity': '1' });
    return out.join('\n');
  }

  function split(c) { // colors and transparency are stored apart
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height), n = c.width * c.height, color = new Uint8Array(n * 3), alpha = new Uint8Array(n);
    for (let i = 0; i < n; i++) { color[i * 3] = data[i * 4]; color[i * 3 + 1] = data[i * 4 + 1]; color[i * 3 + 2] = data[i * 4 + 2]; alpha[i] = data[i * 4 + 3]; }
    return { w: c.width, h: c.height, color, alpha };
  }
  async function pixels(src) {
    const img = new Image(), c = document.createElement('canvas'), S = c.width = c.height = 512; img.src = src;
    await img.decode();
    const iw = img.width || S, ih = img.height || S, k = Math.min(S / iw, S / ih);
    c.getContext('2d').drawImage(img, (S - iw * k) / 2, (S - ih * k) / 2, iw * k, ih * k);
    return split(c);
  }
  function letters(t, size, bold, color, w) {
    const c = document.createElement('canvas'), k = Math.min(6, 4000 / (w + size)); c.width = Math.ceil((w + size * .2) * k); c.height = Math.ceil(size * 1.5 * k);
    const g = c.getContext('2d'); g.scale(k, k); g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; g.fillStyle = color; g.fillText(t, 0, size * 1.1);
    return split(c);
  }

  // ---------- The file ----------
  const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  const wide = s => '<feff' + [...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).padStart(4, '0')).join('') + '>';
  const squeeze = async u => { try { return [new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), ' /Filter /FlateDecode']; } catch { return [u, '']; } };

  V.toPDF = async d => {
    const objs = [null], pics = new Map(), pages = [], add = o => objs.push(o) - 1;
    const stream = async (dict, u, small = true) => { const [z, f] = small ? await squeeze(u) : [u, '']; return [`<< ${dict}${f} /Length ${z.length} >>\nstream\n`, z, '\nendstream']; };
    const root = add(), tree = add(), f1 = add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']), f2 = add(['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']), res = add();
    for (const svg of V.portrait(d)) { const c = add(await stream('', bytes(await draw(svg, pics)))); pages.push(add([`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${res} 0 R /Contents ${c} 0 R >>`])); }
    let names = '';
    for (const p of pics.values()) {
      const m = add(await stream(`/Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceGray /BitsPerComponent 8`, p.alpha));
      names += ` /${p.name} ${add(await stream(`/Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ${m} 0 R`, p.color))} 0 R`;
    }
    const data = add(await stream('/Type /VaporDiagram', bytes(`vapor-diagram:${V.packed(d)};`), false));
    const info = add([`<< /Title ${wide(d.title || 'Untitled diagram')}${d.author ? ` /Author ${wide(d.author)}` : ''} /Creator (VAPOR) >>`]);
    objs[res] = [`<< /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject <<${names} >> >>`];
    objs[tree] = [`<< /Type /Pages /Kids [${pages.map(p => p + ' 0 R').join(' ')}] /Count ${pages.length} >>`];
    objs[root] = [`<< /Type /Catalog /Pages ${tree} 0 R /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> /VaporDiagram ${data} 0 R >>`];
    const parts = [], at = []; let len = 0;
    const push = p => { const u = typeof p === 'string' ? bytes(p) : p; parts.push(u); len += u.length; };
    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    objs.forEach((o, i) => { if (!i) return; at[i] = len; push(`${i} 0 obj\n`); o.forEach(push); push('\nendobj\n'); });
    const start = len;
    push(`xref\n0 ${objs.length}\n0000000000 65535 f \n${at.slice(1).map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  };
}
