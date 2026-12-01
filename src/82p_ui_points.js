// =====================================================================
//  Widget „points“: Koordinaten durch Antippen im Bild setzen
//  def.points = [{ x, y, label, view?: p => Bild-ID, r?: Radius-Parameter }]
//  def.pointLists = [{ key, label, view: p => Bild-ID }]  (Punktlisten „x, y; x, y“)
// =====================================================================
WIDGETS.points = {
  mount(d, box) {
    const P = d.def.points || [], Ls = d.def.pointLists || [];
    d.state.cur = 0;
    if (P.length > 1 && !P.some(q => q.view)) {
      d.state.sel = el('select', { class: 'inp', onchange: e => { d.state.cur = +e.target.value; } }, ...P.map((q, i) => el('option', { value: String(i), text: q.label })));
      box.append(el('div', { class: 'prm prm-sel' }, el('label', { text: 'Antippen im Bild setzt' }), d.state.sel));
    }
    box.append(el('p', { class: 'prm-info', text: Ls.length ? 'Antippen im Referenz- bzw. Zielbild fügt dort einen Punkt hinzu (gleiche Reihenfolge).' : P.some(q => q.view) ? 'Antippen im ersten bzw. letzten Bild setzt dort die Position.' : 'Antippen im Bild setzt die Position.' }));
    if (Ls.length) box.append(el('div', { class: 'row gap-s' }, el('button', { class: 'btn ghost xs', text: 'Punkte löschen', onclick: () => { for (const l of Ls) d.params[l.key] = ''; d.syncControls(); render(); } })));
  },
  unmount() { render(); },
  sync() { render(); },
  viewChanged() { render(); },
  pointer(d, phase, ix, iy, v) {
    if (phase !== 'down') return false;
    const x = Math.round((ix - 0.5) * 10) / 10, y = Math.round((iy - 0.5) * 10) / 10, Ls = d.def.pointLists || [];
    if (Ls.length) {
      const l = Ls.find(q => q.view(d.params) === v.id); if (!l) return false;
      d.params[l.key] = (String(d.params[l.key] || '').trim() ? d.params[l.key] + '; ' : '') + x + ', ' + y;
      d.syncControls(); render(); return true;
    }
    const P = d.def.points || []; if (!P.length) return false;
    const cand = P.map((q, i) => i).filter(i => !P[i].view || P[i].view(d.params) === v.id); if (!cand.length) return false;
    const k = cand.includes(d.state.cur) ? d.state.cur : cand[0], q = P[k];
    d.params[q.x] = x; d.params[q.y] = y; d.syncControls();
    if (d.state.sel) { d.state.cur = (k + 1) % P.length; d.state.sel.value = String(d.state.cur); }
    render(); return true;
  },
  overlay(d, ctx, g, v) {
    const P = d.def.points || [], Ls = d.def.pointLists || [], col = '#f0a641';
    const mark = (x, y, label, r, k = 0) => {
      const X = g.ox + (x + 0.5) * g.z, Y = g.oy + (y + 0.5) * g.z, R = r ? Math.max(4, r * g.z) : 9;
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X, Y, R, 0, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X - R - 5, Y); ctx.lineTo(X - R + 3, Y); ctx.moveTo(X + R - 3, Y); ctx.lineTo(X + R + 5, Y); ctx.moveTo(X, Y - R - 5); ctx.lineTo(X, Y - R + 3); ctx.moveTo(X, Y + R - 3); ctx.lineTo(X, Y + R + 5); ctx.stroke();
      ctx.fillStyle = col; ctx.font = '600 12px "Barlow Semi Condensed", system-ui, sans-serif'; ctx.fillText(label, X + R + 7, k % 2 ? Y + R + 12 : Y - R - 2);
    };
    P.forEach((q, k) => { if (!q.view || q.view(d.params) === v.id) mark(+d.params[q.x] || 0, +d.params[q.y] || 0, t(q.label), q.r ? +d.params[q.r] : 0, k); });
    for (const l of Ls) if (l.view(d.params) === v.id) nums2(d.params[l.key]).forEach((pt, i) => mark(pt[0], pt[1], String(i + 1), 0));
  }
};
