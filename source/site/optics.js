// Lens maths shared by the drawings and the camera. A lens is {s:[[curvature, gap to next, glass, half-width]...], sk, sd, stopR}.
// z runs from the front glass (0) toward the sensor. Distances in millimetres.
const Optics = (() => {
  let GL = {};
  const setGlass = g => { GL = g; };
  const index = (g, um) => { if (!g) return 1; const c = GL[g], q = um * um; return c[0] + c[1] * q + c[2] / q + c[3] / (q * q); };
  function build(raw) {
    const S = []; let z = 0;
    raw.s.forEach((r, i) => { S.push({ c: r[0], z, g: r[2], h: Math.min(r[3] * 1.015 + .05, r[0] ? .985 / Math.abs(r[0]) : 99) }); z += r[1]; });
    const sk = raw.sk, zs = sk < 0 ? raw.sd : S[sk].z + raw.sd;
    return { S, sensor: z, stopZ: zs, stopR: raw.stopR, sk, raw };
  }
  // follow one ray from the scene to the sensor plane; returns the path, or stops where the ray is lost
  function forward(L, o, d, um, stopR, path) {
    let [x, y, z] = o, [l, m, n] = d, n0 = 1; const stop = () => { const t = (L.stopZ - z) / n; return Math.hypot(x + l * t, y + m * t) <= stopR; };
    if (L.sk < 0 && !stop()) return null;
    for (let i = 0; i < L.S.length; i++) {
      const s = L.S[i], t = (s.z - z) / n; x += l * t; y += m * t; z = s.z;
      const F = s.c * (x * x + y * y), G = n - s.c * (l * x + m * y), q = G * G - s.c * F; if (q < 0) return null;
      const e = F / (G + Math.sqrt(q)); x += l * e; y += m * e; z += n * e; if (Math.hypot(x, y) > s.h) return null;
      if (path) path.push([x, y, z]);
      const n1 = index(s.g, um), r = n0 / n1, ci = Math.sqrt(q), k = 1 - r * r * (1 - q); if (k < 0) return null;
      const K = Math.sqrt(k) - r * ci, zz = z - s.z; l = r * l - s.c * K * x; m = r * m - s.c * K * y; n = r * n - s.c * K * zz + K; n0 = n1;
      if (i === L.sk && !stop()) return null;
    }
    return { x, y, z, l, m, n };
  }
  // the same journey backwards, sensor to scene: returns true if it gets out
  function backOK(L, o, d, um, stopR) {
    let [x, y, z] = o, [l, m, n] = d; const N = L.S.length;
    const stop = () => { const t = (L.stopZ - z) / n; return Math.hypot(x + l * t, y + m * t) <= stopR; };
    if (L.sk === N - 1 && !stop()) return false;
    for (let i = N - 1; i >= 0; i--) {
      const s = L.S[i], t = (s.z - z) / n; x += l * t; y += m * t; z = s.z;
      const F = s.c * (x * x + y * y), G = n - s.c * (l * x + m * y), q = G * G - s.c * F; if (q < 0) return false;
      const e = F / (G - Math.sqrt(q)); x += l * e; y += m * e; z += n * e; if (Math.hypot(x, y) > s.h) return false;
      const nIn = index(s.g, um), nOut = i ? index(L.S[i - 1].g, um) : 1, r = nIn / nOut, k = 1 - r * r * (1 - q); if (k < 0) return false;
      const K = -Math.sqrt(k) + r * Math.sqrt(q), zz = z - s.z; l = r * l - s.c * K * x; m = r * m - s.c * K * y; n = r * n - s.c * K * zz + K;
      if (i - 1 === L.sk && !stop()) return false;
    }
    return true;
  }
  // sensor position that makes the tightest dot on the axis for something `dist` away
  function focus(L, dist, stopR) {
    const rays = [], R = Math.min(12.5, L.S[0].h) * Math.min(1, stopR / L.stopR); // the test rays shrink with the iris, or a small iris stops them all
    for (let k = 1; k <= 9; k++) { const h = R * Math.sqrt(k / 9.5), len = Math.hypot(h, dist); const r = forward(L, [0, 0, -dist], [0, h / len, dist / len], .5461, stopR); if (r) rays.push(r); }
    const base = L.sensor + 2500 / Math.max(60, dist - 50); if (rays.length < 3) return base;
    let a = 0, b = 0; for (const r of rays) { const u = r.m / r.n, y0 = r.y - u * r.z; a += u * u; b += u * y0; }
    if (a < 1e-6) return base; const z = -b / a; return Math.max(base - 2.5, Math.min(base + 2.5, z));
  }
  // for each distance from the picture centre, the patch of the rear glass that light can actually come through
  function pupilBounds(L, sensor, stopR, bins = 12) {
    const last = L.S[L.S.length - 1], H = last.h * 1.2, out = new Float32Array(bins * 4), M = 44;
    for (let b = 0; b < bins; b++) {
      const r = 21.8 * b / (bins - 1); let x1 = 0, y0 = 1e9, y1 = -1e9, any = false;
      for (let j = 0; j < M; j++) for (let i = 0; i < M / 2; i++) {
        const x = H * (i + .5) / (M / 2), y = H * (2 * (j + .5) / M - 1), dy = y - r, dz = last.z - sensor, q = Math.hypot(x, dy, dz);
        if (backOK(L, [0, r, sensor], [x / q, dy / q, dz / q], .5461, stopR)) { any = true; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      const g = 2.2 * H / M; if (!any) { x1 = H; y0 = -H; y1 = H; } out.set([x1 + g, y0 - g, y1 + g, 0], b * 4);
    }
    return out;
  }
  return { setGlass, index, build, forward, backOK, focus, pupilBounds };
})();
if (typeof module !== 'undefined') module.exports = Optics;
