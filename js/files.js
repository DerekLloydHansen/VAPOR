// Saving, exporting and reading files. Every export carries the whole diagram, so it can be opened again.
window.VAPOR = window.VAPOR || {};
{
  const V = VAPOR, enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = s => { let o = ''; for (const b of enc.encode(s)) o += String.fromCharCode(b); return btoa(o); };
  const unb64 = s => dec.decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  const pack = d => JSON.stringify({ seal: V.seal(d), diagram: d });
  V.packed = d => b64(pack(d));
  const MAX = 30e6;

  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = u => { let c = 0xffffffff; for (const b of u) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

  // PNG allows named text blocks. The diagram goes into one called "vapor-diagram", just before the end.
  function addPngText(png, text) {
    const body = enc.encode('tEXtvapor-diagram\0' + text), chunk = new Uint8Array(body.length + 8), dv = new DataView(chunk.buffer);
    dv.setUint32(0, body.length - 4); chunk.set(body, 4); dv.setUint32(body.length + 4, crc(body));
    const out = new Uint8Array(png.length + chunk.length), at = png.length - 12;
    out.set(png.subarray(0, at)); out.set(chunk, at); out.set(png.subarray(at), at + chunk.length);
    return out;
  }
  function readPngText(u) {
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), key = 'vapor-diagram\0';
    for (let p = 8; p + 12 <= u.length;) {
      const n = dv.getUint32(p), type = String.fromCharCode(...u.subarray(p + 4, p + 8));
      if (p + 12 + n > u.length) break;
      if (type === 'tEXt') { const s = dec.decode(u.subarray(p + 8, p + 8 + n)); if (s.startsWith(key)) return s.slice(key.length); }
      p += 12 + n;
    }
    return null;
  }

  V.toSVG = (d, o) => V.page(d, { ...o, embed: b64(pack(d)) }).svg;
  V.toPNG = async (d, o, scale = 2) => {
    const pg = V.page(d, o), img = new Image();
    img.src = 'data:image/svg+xml;base64,' + b64(pg.svg);
    await img.decode();
    scale = Math.min(scale, 12000 / Math.max(pg.w, pg.h), Math.sqrt(1e8 / (pg.w * pg.h)));
    const c = document.createElement('canvas'); c.width = Math.round(pg.w * scale); c.height = Math.round(pg.h * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('The image is too large to export.')), 'image/png'));
    return new Blob([addPngText(new Uint8Array(await blob.arrayBuffer()), b64(pack(d)))], { type: 'image/png' });
  };
  V.toFile = d => JSON.stringify({ format: 'vapor-file', ...JSON.parse(pack(d)) }, null, 1);

  // Returns { doc, intact }. "intact" says whether the checksum matches.
  V.readFile = async file => {
    if (file.size > MAX) throw new Error('This file is too large.');
    const u = new Uint8Array(await file.arrayBuffer());
    let text;
    if (u[0] === 0x89 && u[1] === 0x50) {
      const t = readPngText(u);
      if (!t) throw new Error('This image has no VAPOR data. It may be a screenshot, or another program may have saved it again.');
      text = unb64(t);
    } else if (u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44 && u[3] === 0x46) {
      const m = dec.decode(u).match(/vapor-diagram:([A-Za-z0-9+/=]+);/);
      if (!m) throw new Error('This PDF has no VAPOR data. Another program may have made it or saved it again.');
      text = unb64(m[1]);
    } else {
      text = dec.decode(u);
      if (/^\s*(<\?xml[^>]*>\s*)?<svg/i.test(text)) {
        const m = text.match(/<metadata id="vapor-data">([A-Za-z0-9+/=\s]+)<\/metadata>/);
        if (!m) throw new Error('This SVG has no VAPOR data.');
        text = unb64(m[1]);
      }
    }
    let raw;
    try { raw = JSON.parse(text); } catch { throw new Error('This is not a VAPOR file.'); }
    const inner = raw && raw.diagram ? raw.diagram : raw;
    return { doc: V.clean(inner), intact: !!raw && raw.seal === V.seal(inner) };
  };

  V.save = async (name, data, type) => {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    if (window.claude?.use) { // running as a page on claude.ai, where plain downloads are blocked
      const dl = await window.claude.use('downloads');
      if (!dl) throw new Error('This preview cannot save files. Open the app on its own site to save files.');
      await dl.save({ filename: name, data: blob });
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  V.fileName = d => (d.title || 'vapor-diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + d.id.toLowerCase();

  // A picture somebody picked, as an icon that travels inside the diagram.
  V.readIcon = async file => {
    if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type)) throw new Error('Choose an SVG, PNG, JPEG, GIF or WebP image.');
    if (file.size > 10e6) throw new Error('Choose an image under 10 MB.');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url;
      try { await img.decode(); } catch { throw new Error('This image could not be read.'); }
      const S = 256, k = Math.min(S / (img.width || S), S / (img.height || S)), c = document.createElement('canvas'); c.width = c.height = S;
      const w = (img.width || S) * k, h = (img.height || S) * k;
      c.getContext('2d').drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      return { name: file.name.replace(/\.\w+$/, '').slice(0, 60) || 'Custom icon', cat: 'custom', img: c.toDataURL('image/png') };
    } finally { URL.revokeObjectURL(url); }
  };
}
