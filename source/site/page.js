{
const $ = id => document.getElementById(id), O = Optics, NS = 'http://www.w3.org/2000/svg';
const PHRASE = {
  pane: 'A flat pane of glass and a hole. Light goes straight through and lands everywhere.', birth: 'A new sliver of glass slips in.', swap: 'One piece of glass vanishes and another appears.', death: 'A piece of glass drops out.',
  split: 'One piece of glass cracks into two.', cement: 'Two neighbours fuse into one block.', uncement: 'A fused pair comes apart.', hole: 'The hole moves to a different gap.', glass: 'One piece turns into a different kind of glass.',
  nudge: 'Curves and gaps drift a little.', bend: 'One piece of glass bends.', flip: 'One piece turns back to front.', cross: 'The front half of one parent joins the back half of another.', grow: 'No accident this time; it just keeps growing up.', polish: 'The last polish. Every curve settles.' };
const blur = r => r.blur / 1000;
const um = r => { const b = blur(r); return b >= 1 ? b.toFixed(1) + ' mm' : b >= .1 ? b.toFixed(2) + ' mm' : (b * 1000).toFixed(b < .02 ? 1 : 0) + ' thousandths of a mm'; };
let X0 = -34, D, line = [], cur = 0, lens, raw, cam, focusT = .3, stopK = 0, blades = 0, id = null, anim = 0, visible = true, aim = [0, 0], punched = false;
const distOf = t => t > .9985 ? 1e7 : 450 / (1 - t), tOf = d => 1 - 450 / d;
// where something in the scene lands in the picture, from -1 to 1 each way
const land = m => { const k = 50 * (1 + 50 / (distOf(focusT) - 50)) / m[1]; return [m[2] * k / 18, m[3] * k / 12]; };
const PUNCH = .25, crop = () => { if (!punched) return [0, 0, 1]; const e = 1 - PUNCH, c = v => Math.max(-e, Math.min(e, v)); return [c(aim[0]), c(aim[1]), PUNCH]; };
const fnum = () => 2 * 2 ** (stopK / 6);

// ---- drawing the glass ----
const sag = (c, h) => { const q = 1 - c * c * h * h; return c * h * h / (1 + Math.sqrt(Math.max(q, 0))); };
function glassPath(a, b) {
  const H = Math.max(a.h, b.h), edge = s => { const e = Math.min(H, Math.abs(s.c) > 1e-6 ? .97 / Math.abs(s.c) : 99); const p = []; for (let i = -14; i <= 14; i++) { const y = e * i / 14; p.push([s.z + sag(s.c, y), y]); } if (e < H) { p.unshift([p[0][0], -H]); p.push([p[p.length - 1][0], H]); } return p; };
  return 'M' + [...edge(a), ...edge(b).reverse()].map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';
}
function glassSVG(L, tone) {
  let s = ''; for (let i = 0; i < L.S.length - 1; i++) if (L.S[i].g) { const n = D.glass[L.S[i].g][4]; s += `<path d="${glassPath(L.S[i], L.S[i + 1])}" fill="${tone}" fill-opacity="${(.30 + (n - 1.48) * 1.25).toFixed(2)}" stroke="${tone}" stroke-width=".45"/>`; }
  return s;
}
const holeSVG = (L, r, col) => { const m = L.stopR + 5; return `<path d="M${L.stopZ} ${-r}V${-Math.max(m, r + 5)}M${L.stopZ} ${r}V${Math.max(m, r + 5)}" stroke="${col}" stroke-width="1.5" fill="none"/>`; };
function fan(L, field, dist, sensor, stopR) {
  const h0 = L.S[0].h * 1.25, th = field * 21.63 / 50, all = [];
  for (let i = 0; i <= 80; i++) { const y = h0 * (i / 40 - 1); let o, d; const zf = Math.min(0, sag(L.S[0].c, L.S[0].h)) - .5; if (dist > 5e5) { const q = Math.hypot(th, 1); o = [0, y - th * 1, zf - 1]; d = [0, th / q, 1 / q]; } else { const dy = y + th * dist, dz = dist + zf, q = Math.hypot(dy, dz); o = [0, y, zf]; d = [0, dy / q, dz / q]; }
    const p = [], r = O.forward(L, o, d, .5461, stopR, p); if (r) all.push({ o, d, p, r }); }
  if (!all.length) return ''; const N = Math.min(7, all.length); let s = '';
  for (let k = 0; k < N; k++) { const a = all[Math.round(k * (all.length - 1) / Math.max(1, N - 1))], z0 = X0, y0 = a.o[1] + a.d[1] / a.d[2] * (z0 - a.o[2]), e = sensor - a.r.z, y1 = a.r.y + a.r.m / a.r.n * e; s += `M${z0} ${y0.toFixed(2)}` + a.p.map(q => `L${q[2].toFixed(2)} ${q[1].toFixed(2)}`).join('') + `L${sensor.toFixed(2)} ${y1.toFixed(2)}`; }
  return s;
}
function drawLens(sensor, sr) {
  const L = lens, d = distOf(focusT), svg = $('draw'), H = 72, cw = svg.parentNode.clientWidth, W = Math.max(sensor + 38, H * cw / Math.min(innerHeight * .33, 330)); X0 = Math.min(-26, sensor + 4 - W); const fs = 14 * (sensor + 4 - X0) / cw; svg.setAttribute('viewBox', `${X0} ${-H / 2} ${sensor + 4 - X0} ${H}`);
  const f = [[0, '#ffb469'], [.65, '#ff8fa3'], [1, '#c9a6ff']];
  svg.innerHTML = `<g transform="scale(1 -1)">${glassSVG(L, '#a9ecd6')}${f.map(([h, c]) => `<path d="${fan(L, h, d, sensor, sr)}" fill="none" stroke="${c}" stroke-width=".28" stroke-opacity=".95"/>`).join('')}${holeSVG(L, sr, '#f7eef8')}<path d="M${sensor} -21.6V21.6" stroke="#f7eef8" stroke-width="1.3"/></g>
  <g font-family="Jost,sans-serif" font-size="${fs}" fill="#d9c3dd"><text x="${X0 + .5}" y="${fs - 35.5}">Scene this way</text><text x="${L.stopZ}" y="${Math.min(35, Math.max(L.stopR, sr) + 6 + fs)}" text-anchor="middle">Iris</text><text x="${sensor}" y="${23 + fs}" text-anchor="end">Sensor</text></g>`;
}
function tileSVG(r) { const L = O.build(r), z = L.S[L.S.length - 1].z, x0 = -12 + (z - 84) / 2 - 0; return `<svg viewBox="${Math.min(-10, x0)} -30 104 60" aria-hidden="true"><g transform="scale(1 -1)">${glassSVG(L, 'currentColor')}${holeSVG(L, L.stopR, 'currentColor')}</g></svg>`; }

// ---- camera state ----
let quality = 1, spp = 1, per = 500, last = 0, slow = 0, settle = 1, changed = 0;
function shoot() {
  changed = performance.now();
  raw = line[cur]; lens = O.build(raw); const sr = raw.stopR * 2 / fnum(), sensor = O.focus(lens, distOf(focusT), sr);
  drawLens(sensor, sr); const N = fnum();
  if (cam) cam.set({ lens, sensor, stopR: sr, blades, expo: 5.1 * (N / 2) ** 2, bounds: O.pupilBounds(lens, sensor, sr), crop: crop(), glass: D.glass });
  const d = distOf(focusT); $('distO').textContent = d > 5e4 ? 'Infinity' : d >= 1000 ? (d / 1000).toFixed(d < 1e4 ? 2 : 0) + ' m' : Math.round(d / 10) + ' cm'; $('stopO').textContent = 'f/' + (N < 10 ? N.toFixed(1) : N.toFixed(0)).replace('.0', '');
  const near = Camera.MARKS.findIndex(m => Math.abs(tOf(m[1]) - focusT) < .006); [...$('marks').children].forEach((b, i) => b.setAttribute('aria-pressed', i === near));
  $('ageO').textContent = raw.human ? 'Human design' : `${cur + 1} of ${line.length}, generation ${raw.gen}`;
  const n = raw.s.filter(s => s[2]).length; $('life').innerHTML = raw.human ? `${raw.name}, re-tuned to these rules. Average blur <b>${um(raw)}</b>` : `${PHRASE[raw.mut] || ''} ${n} ${n === 1 ? 'piece' : 'pieces'} of glass. Average blur <b>${um(raw)}</b>`;
}
function fit(q) { if (!cam) return; const r = $('view').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(r.width * dpr), h = Math.round(w * 2 / 3); if ($('cam').width !== w) { $('cam').width = w; $('cam').height = h; }
  const iw = Math.max(240, Math.round(Math.min(w, 2200) * q / 6) * 6); cam.size(iw, Math.round(iw * 2 / 3)); }
// while something is moving, a slow computer gets a smaller picture; once it is still, everyone gets the full one
function tick(t) {
  requestAnimationFrame(tick); if (!cam || !lens || !visible) { last = 0; return; }
  const moving = !!anim || performance.now() - changed < 700, q = moving ? quality : Math.max(quality, settle);
  if (!moving && cam.frame * spp > 1600) { last = 0; return; }
  const dt = last ? t - last : 0; last = t;
  if (dt) { slow = slow * .8 + dt * .2;
    if (moving && slow > 60 && quality > .3) { if (spp > 1) spp = 1; else if (per > 600) per = 500; else quality *= .82; slow = 30; }
    else if (!moving && slow > 900 && settle > .5) { spp = 1; per = 500; settle *= .75; slow = 300; }
    else if (slow < 20 && cam.frame > 12) { if (per < 1500) per += 250; else if (spp < 4) spp++; slow = 28; } }
  if (anim) { const k = Math.max(0, Math.min(1, (t - anim.t0) / anim.ms)); anim.f(k); if (k >= 1) { const e = anim.end; anim = 0; if (e) e(); } }
  fit(q); cam.step(spp, per); cam.show();
}
const run = (ms, f, end) => { anim = { t0: performance.now(), ms, f, end }; };
function setAge(i) { cur = Math.max(0, Math.min(line.length - 1, i)); $('age').value = cur; shoot(); }
const go = m => { setFocus(tOf(m[1])); aim = land(m); if (punched) shoot(); };
function setFocus(t) { focusT = Math.max(0, Math.min(1, t)); $('dist').value = Math.round(focusT * 1000); shoot(); }
async function load(key, jump) {
  anim = 0; $('play').textContent = 'Watch it evolve'; const h = D.humans.find(x => x.id === key);
  line = h ? [h] : (await (await fetch('lines/' + key + '.json')).json()); id = key; $('age').max = Math.max(1, line.length - 1); $('age').disabled = $('play').disabled = !!h; setAge(line.length - 1); $('home').hidden = key === D.hero;
  document.querySelectorAll('.tile').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key));
  if (jump) $('top').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

// ---- the wall and the chart ----
function wall() {
  $('worlds').innerHTML = D.worlds.map(w => { const R = D.runs.filter(r => r.world === w.id).sort((a, b) => blur(a) - blur(b)), hs = D.humans.filter(h => h.world === w.id);
    return `<div class="world"><h3>${w.name}</h3><p>${w.note}</p><div class="grid">${hs.map(h => `<button class="tile human" data-k="${h.id}" aria-pressed="false">${tileSVG(h)}${h.name}<span>human, blur ${(blur(h) * 1000).toFixed(1)}</span></button>`).join('')}${R.map(r => `<button class="tile" data-k="${r.id}" aria-pressed="false">${tileSVG(r)}${D.fams[r.fam]}<span>blur ${(blur(r) * 1000).toFixed(1)}</span></button>`).join('')}</div></div>`; }).join('');
  $('worlds').onclick = e => { const b = e.target.closest('.tile'); if (b) load(b.dataset.k, true); };
}
function strip() {
  const svg = $('strip'), W = svg.clientWidth || 700, rowH = 96, lab = W < 620 ? 0 : 230, top = 20, H = top + rowH * D.worlds.length + 44, x0 = lab + 10, x1 = W - 14, max = D.axis, X = v => x0 + (x1 - x0) * Math.min(1, v / max); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px';
  let s = ''; for (let v = 0; v <= max; v += 10) s += `<path d="M${X(v)} ${top - 8}V${H - 40}" stroke="#6a4272" stroke-width="1"/><text x="${X(v)}" y="${H - 20}" fill="#d9c3dd" font-size="14" text-anchor="middle">${v}</text>`;
  s += `<text x="${x1}" y="${H - 1}" fill="#d9c3dd" font-size="14" text-anchor="end">Average blur, thousandths of a millimetre. Further left is sharper.</text>`;
  D.worlds.forEach((w, k) => { const y = top + rowH * (k + .5) + (lab ? 0 : 8); s += `<text x="${lab ? 0 : x0}" y="${lab ? y + 5 : y - 24}" fill="#f7eef8" font-size="16">${w.short}</text>`;
    const used = []; D.runs.filter(r => r.world === w.id).map(r => [blur(r) * 1000, r]).sort((a, b) => a[0] - b[0]).forEach(([v, r]) => { let j = 0; const o = [0, -11, 11, -22, 22]; while (j < 4 && used.some(u => u[1] === o[j] && Math.abs(u[0] - X(v)) < 13)) j++; used.push([X(v), o[j]]); s += `<circle data-k="${r.id}" cx="${X(v)}" cy="${y + o[j]}" r="6" fill="#a9ecd6" style="cursor:pointer"><title>${D.fams[r.fam]}, blur ${v.toFixed(1)}</title></circle>${v > max ? `<text x="${x1 - 12}" y="${y + 5}" text-anchor="end" fill="#d9c3dd" font-size="14">One run went nowhere: ${v.toFixed(0)}</text>` : ''}`; });
    D.humans.filter(h => h.world === w.id).forEach(h => { const v = blur(h) * 1000; s += `<path d="M${X(v)} ${y - 30}V${y + 42}" stroke="#ffb469" stroke-width="3"/><text x="${X(v) + (X(v) > W * .7 ? -8 : 8)}" y="${y + 40}" fill="#ffb469" font-size="14" text-anchor="${X(v) > W * .7 ? 'end' : 'start'}">${h.name} ${v.toFixed(1)}</text>`; }); });
  svg.innerHTML = s; svg.onclick = e => { const k = e.target.dataset && e.target.dataset.k; if (k) load(k, true); };
}
function accidents() {
  const A = [['Birth', 'birth', 'A sliver of glass with no power slips into a gap.'], ['Swap', 'swap', 'One piece leaves, a new one arrives.'], ['Death', 'death', 'A piece drops out.'], ['Split', 'split', 'One piece cracks into two.'], ['Fuse, or come apart', 'cement', 'Neighbours cement together, or a cemented pair separates.'], ['New glass', 'glass', 'A piece turns into another glass from the catalogue.'], ['Sex', 'cross', 'Front of one parent, back of another, joined at the hole.'], ['Wandering hole', 'hole', 'The iris moves to another gap.'], ['Drift', 'nudge', 'Curves, bends and gaps shift a little, or a piece turns round.']];
  $('acc').innerHTML = A.map(a => `<li><b>${a[0]}</b><br>${a[2]} <span style="color:var(--soft)">${D.muts[a[1]] || 0} in the winners’ ancestry</span></li>`).join('');
}

// ---- controls ----
$('age').oninput = e => { anim = 0; $('play').textContent = 'Watch it evolve'; setAge(+e.target.value); };
$('dist').oninput = e => { anim = 0; focusT = e.target.value / 1000; shoot(); };
$('stop').oninput = e => { stopK = +e.target.value; shoot(); };
$('blades').onclick = e => { const b = e.target.closest('[data-b]'); if (!b) return; blades = +b.dataset.b; $('blades').querySelectorAll('[data-b]').forEach(x => x.setAttribute('aria-pressed', x === b)); shoot(); };
const ease = k => k * k * (3 - 2 * k);
$('pull').onclick = () => { const E = Camera.MARKS.find(m => m[0] === 'Earth'), J = Camera.MARKS.find(m => m[0] === 'Jupiter'), a = tOf(E[1]), b = tOf(J[1]); go(E); const from = aim, to = land(J); run(4200, k => { const e = ease(Math.max(0, k * 1.25 - .25)); aim = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]; setFocus(a + (b - a) * e); }); };
$('punch').onclick = () => { punched = !punched; $('punch').setAttribute('aria-pressed', punched); $('punch').textContent = punched ? 'Pull back out' : 'Punch in'; shoot(); };
$('play').onclick = () => { if (anim) { anim = 0; $('play').textContent = 'Watch it evolve'; return; } $('play').textContent = 'Pause'; const n = line.length - 1; let shown = -1; run(16000, k => { const i = Math.round(n * k ** 1.7); if (i !== shown) { shown = i; setAge(i); } }, () => { $('play').textContent = 'Watch it evolve'; }); };
$('home').onclick = () => load(D.hero);
$('cam').onclick = e => {
  const r = $('cam').getBoundingClientRect(), c = crop(), x = c[0] + c[2] * ((e.clientX - r.left) / r.width * 2 - 1), y = c[1] + c[2] * (1 - (e.clientY - r.top) / r.height * 2); let best = null, bd = 1e9;
  for (const m of Camera.MARKS) { const l = land(m); let q = Math.hypot((l[0] - x) * 1.5, l[1] - y); if (m[1] > 2000) q = m[1] < 3000 ? (y > .32 ? .2 : 9) : (y < .1 ? .22 : 9); if (q < bd) { bd = q; best = m; } }
  anim = 0; if (best) { aim = best[1] > 2000 ? [x, y] : land(best); setFocus(tOf(best[1])); }
};
addEventListener('resize', () => { if (lens) shoot(); }); const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }); io.observe($('view'));

(async () => {
  try { D = await (await fetch('data.json')).json(); } catch (e) { $('msg').textContent = 'The lens data did not load. Reload the page to try again.'; return; }
  O.setGlass(D.glass); $('marks').innerHTML = Camera.MARKS.map((m, i) => `<button data-i="${i}">${m[0][0].toUpperCase() + m[0].slice(1)}</button>`).join(''); $('marks').onclick = e => { const b = e.target.closest('button'); if (b) { anim = 0; go(Camera.MARKS[b.dataset.i]); } };
  accidents(); wall(); strip(); const ro = new ResizeObserver(strip); ro.observe($('race'));
  focusT = tOf(Camera.MARKS[1][1]); aim = land(Camera.MARKS[1]); $('dist').value = Math.round(focusT * 1000); $('cam').style.opacity = 0; await load(D.hero);
  // the still photograph stays up, and the dials work, while the camera gets ready
  cam = await Camera.create($('cam'), m => { $('msg').textContent = m + ' This still was taken with the first lens. The drawings and dials still work.'; $('cam').hidden = $('punch').hidden = true; });
  if (cam) { $('msg').textContent = ''; $('cam').style.opacity = 1; shoot(); } window.ready = true; if (!window.HOLD) requestAnimationFrame(tick);
  window.dev = { size: () => [cam.w, $('cam').width], load, setAge, setFocus, fit, go: (n, s, p, q) => { fit(q || 1); for (let i = 0; i < n; i++) cam.step(s, p); cam.show(); cam.finish(); }, set stop(k) { stopK = k; shoot(); }, get D() { return D; } };
})();
}
