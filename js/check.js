// Feedback on a diagram. The rules come from the VAPOR slides and are grouped like the grading rubric.
// Levels: "need" is a rule the language requires, "look" is a judgment call, "ok" is something done well.
window.VAPOR = window.VAPOR || {};
{
  const V = VAPOR;
  V.check = (d, G = V.layout(d)) => {
    const out = [];
    const add = (level, group, msg, ids = [], fix) => out.push({ level, group, msg, ids, fix });
    const DESC = 'Scenario description', COMP = 'Use of components', STEP = 'Steps', CLASS = 'Attack classification', ORG = 'Organization';
    const free = d.nodes.filter(n => !n.on), q = s => `"${s}"`;
    // Every placed icon, wherever it sits.
    const icons = d.nodes.flatMap(n => [{ ...n, host: null }, ...n.ann.map(a => ({ ...a, host: n }))]);
    const of = (...k) => icons.filter(i => k.includes(i.icon));
    const name = n => V.nameOf(d, n), num = e => { const i = d.steps.findIndex(s => s.marks.some(m => m.on === e.id)); return i < 0 ? 0 : i + 1; };
    const arrow = e => num(e) ? `arrow ${num(e)}` : `the arrow from ${name(d.nodes.find(n => n.id === e.from))} to ${name(d.nodes.find(n => n.id === e.to))}`;
    if (!d.nodes.length) { add('need', COMP, 'The canvas is empty. Start with the attacker, then add the target.'); return out; }

    // Description
    const wc = d.description.trim().split(/\s+/).filter(Boolean).length;
    if (!wc) add('need', DESC, 'Write the description: who attacks, why, how, and what happens in the end.');
    else if (wc < 25) add('look', DESC, `The description has ${wc} words. Make sure it gives the motive, the key actions and the outcome.`);
    else add('ok', DESC, 'The description is a full paragraph.');
    if (!d.title.trim()) add('look', DESC, 'Give the diagram a title.');

    // Components
    if (!of('attacker').length) add('need', COMP, 'There is no attacker. Every diagram needs one.');
    else add('ok', COMP, 'The attacker is shown.');
    const weak = of('vulnerable', 'user-error');
    if (!weak.length) add('need', COMP, 'No weakness is shown. Attach Vulnerable to an object, or User Error to a person.');
    else {
      const loose = weak.filter(i => !i.host && !i.on);
      if (loose.length) add('need', COMP, `${name(loose[0])} stands alone. Attach it to the person or the object that has the weakness.`, loose.map(i => i.id));
      else add('ok', COMP, 'The weakness is shown.');
      for (const i of of('user-error')) if (i.host && !['user', 'protector', 'attacker'].includes(i.host.icon)) add('look', COMP, `User Error is on ${name(i.host)}. It usually belongs on the person who made the mistake.`, [i.id]);
    }
    const tri = of('cia-triangle'), shown = ['C', 'I', 'A'].filter(c => tri.some(t => t.text.includes(c)));
    if (!tri.length) add('need', COMP, 'There is no CIA triangle. Attach one where the attack does its damage.');
    else {
      const blank = tri.filter(t => !t.text);
      if (blank.length) add('need', COMP, 'A CIA triangle is empty. Select it and choose C, I or A.', blank.map(t => t.id));
      else add('ok', COMP, 'The outcome is shown in a CIA triangle.');
    }
    const loners = free.filter(n => n.icon !== 'cia-triangle' && !weak.some(w => w.id === n.id) && !d.edges.some(e => e.from === n.id || e.to === n.id) && !d.steps.some(s => s.marks.some(m => m.on === n.id)) && !free.some(o => o !== n && Math.abs(o.x - n.x) < (o.size + n.size) / 2 + 24 && Math.abs(o.y - n.y) < (o.size + n.size) / 2 + 24));
    for (const n of loners) add('look', COMP, `${name(n)} is not connected to anything. Draw an arrow to it, or remove it if the attack does not need it.`, [n.id]);
    const notes = free.filter(n => V.isAnnotation(V.icon(d, n.icon)) && n.icon !== 'cia-triangle' && !weak.some(w => w.id === n.id));
    for (const n of notes) add('look', COMP, `${name(n)} describes something else, so it should be attached to an object or an arrow.`, [n.id]);

    const same = {};
    free.forEach(n => (same[[n.icon, n.text, n.label].join('\u0000')] ||= []).push(n));
    for (const list of Object.values(same)) {
      if (list.length < 2) continue;
      const nm = V.icon(d, list[0].icon).name, actor = V.icon(d, list[0].icon).cat === 'actor', named = list[0].label || list[0].text;
      add('look', COMP, named ? `${name(list[0])} appears ${list.length} times. If it is the same object, use one icon with several arrows.` : actor ? `There are ${list.length} ${nm} icons with no names. If they are different people, label them. If they are the same person, keep one.` : `There are ${list.length} ${nm} icons that look the same. Label them if they differ, or keep one.`, list.map(n => n.id));
    }
    for (const i of of('custom-file')) if (!i.text) add('look', COMP, 'A Custom File has no text. Type what it holds, such as SQL, or use the plain File icon.', [i.id]);
    for (const i of icons) {
      const ic = V.icon(d, i.icon);
      if (ic.cat !== 'extra') continue;
      const m = V.findIcons(ic.name)[0];
      if (m && m.score >= 1.8) add('look', COMP, `You used the extra icon ${q(ic.name)}. VAPOR already has ${q(V.ICONS[m.id].name)}, which readers will know.`, [i.id]);
    }
    const byPair = {};
    d.edges.forEach(e => { if (e.from !== e.to) (byPair[[e.from, e.to].sort().join('|')] ||= []).push(e); });
    for (const list of Object.values(byPair)) {
      const a = list.find(e => !e.both), b = a && list.find(e => !e.both && e.from === a.to && !d.nodes.some(n => n.on === e.id));
      if (a && b && !d.nodes.some(n => n.on === a.id)) add('look', COMP, `Two arrows run in opposite directions between ${name(d.nodes.find(n => n.id === a.from))} and ${name(d.nodes.find(n => n.id === a.to))}. If they are one exchange, use a single two-way arrow.`, [a.id, b.id]);
    }

    // Steps
    if (!d.edges.length) add('need', STEP, 'There are no arrows. Connect the objects to show how the attack flows.');
    const bare = d.edges.filter(e => !num(e));
    if (bare.length) add('need', STEP, bare.length === 1 ? `Give ${arrow(bare[0])} a step number.` : `${bare.length} arrows have no step number.`, bare.map(e => e.id));
    const lost = d.steps.map((s, i) => [s, i + 1]).filter(([s]) => !s.marks.length);
    for (const [, n] of lost) add('need', STEP, `Step ${n} is written but its number is not on the diagram. Select an arrow or an object and give it step ${n}.`);
    const mute = d.steps.map((s, i) => [s, i + 1]).filter(([s]) => !s.text.trim());
    if (mute.length) add('need', STEP, mute.length === 1 ? `Step ${mute[0][1]} has no explanation.` : `Steps ${mute.map(m => m[1]).join(', ')} have no explanation.`, mute.flatMap(([s]) => s.marks.map(m => m.id)));
    if (d.steps.length && !lost.length && !mute.length && !bare.length) add('ok', STEP, 'Every number on the diagram matches a written step.');
    for (const [i, s] of d.steps.entries()) if (s.text.trim().split(/\s+/).length > 40) add('look', STEP, `Step ${i + 1} is long. Keep it to one action, or split it in two.`, s.marks.map(m => m.id));

    // Classification
    if (!d.objective.trim()) add('need', CLASS, 'State the objective: one sentence on what the attacker wants.');
    if (!d.attackType.trim()) add('need', CLASS, 'Name the attack type, such as a CAPEC, an ATT&CK technique or a CWE.');
    if (!d.cia.length) add('need', CLASS, 'Choose the CIA violation in the write-up.', [], shown.length ? { label: 'Copy from the diagram', cia: shown } : undefined);
    else if (shown.length && shown.join() !== d.cia.join()) add('need', CLASS, `The write-up says ${d.cia.join(', ')} but the triangles show ${shown.join(', ')}.`, tri.map(t => t.id), { label: 'Match the write-up to the diagram', cia: shown });
    else if (shown.length) add('ok', CLASS, 'The CIA violation matches the diagram.');

    // Organization
    const cross = [];
    for (let i = 0; i < d.edges.length; i++) for (let j = i + 1; j < d.edges.length; j++) if (crosses(G.edges[d.edges[i].id], G.edges[d.edges[j].id])) cross.push([d.edges[i], d.edges[j]]);
    if (cross.length) for (const [a, b] of cross.slice(0, 4)) add('look', ORG, `${cap(arrow(a))} crosses ${arrow(b)}. Move an object, or bend one of the arrows.`, [a.id, b.id]);
    else if (d.edges.length > 1) add('ok', ORG, 'No arrows cross.');
    for (const e of d.edges) for (const n of free) {
      if (n.id === e.from || n.id === e.to) continue;
      const b = G.boxes[n.id][0];
      if (G.edges[e.id].pts.some(p => p.x > b.x + 4 && p.x < b.x + b.w - 4 && p.y > b.y + 4 && p.y < b.y + b.h - 4)) add('look', ORG, `${cap(arrow(e))} runs through ${name(n)}. Bend the arrow around it.`, [e.id, n.id]);
    }
    for (let i = 0; i < d.nodes.length; i++) for (let j = i + 1; j < d.nodes.length; j++) {
      const a = G.boxes[d.nodes[i].id][0], b = G.boxes[d.nodes[j].id][0];
      if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 8 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 8) add('look', ORG, `${name(d.nodes[i])} and ${name(d.nodes[j])} overlap.`, [d.nodes[i].id, d.nodes[j].id]);
    }
    if (d.steps.length > 8 && !d.containers.length) add('look', ORG, `There are ${d.steps.length} steps. Containers can split a long attack into stages.`);
    return out;
  };
  const cap = s => s[0].toUpperCase() + s.slice(1);

  function crosses(g, h) {
    const thin = x => x.kind === 'line' ? [x.pts[0], x.pts.at(-1)] : x.pts.filter((_, i) => i % 6 === 0 || i === x.pts.length - 1);
    const P = thin(g), Q = thin(h), side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    for (let i = 1; i < P.length; i++) for (let j = 1; j < Q.length; j++) {
      const [a, b, c, e] = [P[i - 1], P[i], Q[j - 1], Q[j]];
      if (side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0) return true;
    }
    return false;
  }
}
