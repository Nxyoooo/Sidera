//! Ausrichtungspunkte (matchAP in 76p_planetary.js) und Ellipsenprofile (aiEllProfile in 85_ai_procs.js)
use crate::simd::D2;
use crate::{sl, slm};

struct Ap<'a> { r: &'a [f32], c: &'a [f32], w: isize, x: isize, y: isize, half: isize }

impl Ap<'_> {
    /// normierte Kreuzkorrelation; Summen in zwei Bahnen (Reihenfolge anders als in JS, Abweichung ~1e-15)
    fn zncc(&self, dx: isize, dy: isize, st: usize) -> f64 {
        let (h, n1) = (self.half, (2 * self.half) as usize);
        let z = D2::splat(0.0);
        let (mut sr, mut sc, mut srr, mut scc, mut src) = (z, z, z, z, z);
        let mut t = [0f64; 5];
        let mut n = 0f64;
        let mut y = self.y - h;
        while y < self.y + h {
            let ro = (y * self.w + self.x - h) as usize;
            let co = ((y + dy) * self.w + dx + self.x - h) as usize;
            let (a, b) = (&self.r[ro..ro + n1], &self.c[co..co + n1]);
            let mut x = 0;
            while x + st < n1 {
                let (p, q) = (D2::set(a[x] as f64, a[x + st] as f64), D2::set(b[x] as f64, b[x + st] as f64));
                sr = sr + p; sc = sc + q; srr = srr + p * p; scc = scc + q * q; src = src + p * q;
                x += 2 * st; n += 2.0;
            }
            if x < n1 {
                let (p, q) = (a[x] as f64, b[x] as f64);
                t[0] += p; t[1] += q; t[2] += p * p; t[3] += q * q; t[4] += p * q; n += 1.0;
            }
            y += st as isize;
        }
        for (d, v) in t.iter_mut().zip([sr, sc, srr, scc, src]) { let a = v.arr(); *d += a[0] + a[1]; }
        let cov = t[4] - t[0] * t[1] / n;
        let (vr, vc) = (t[2] - t[0] * t[0] / n, t[3] - t[1] * t[1] / n);
        if vr > 1e-12 && vc > 1e-12 { cov / (vr * vc).sqrt() } else { -1.0 }
    }
}

/// je Punkt: dx, dy, Rand (0/1), Güte. Der Aufrufer stellt sicher, dass Fenster ± R im Bild liegen (sonst Trap).
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_match_aps(r: *const f32, c: *const f32, w: usize, h: usize, pts: *const i32, n: usize, half: usize, rad: usize, out: *mut f64) {
    let (r, c, pts, out) = (sl(r, w * h), sl(c, w * h), sl(pts, 2 * n), slm(out, 4 * n));
    let ri = rad as isize;
    let cs = if half >= 24 { 4 } else if half >= 14 { 3 } else { 2 };
    let par = |m: f64, c0: f64, p: f64| { let d = m - 2.0 * c0 + p; if d < -1e-12 { (0.5 * (m - p) / d).clamp(-0.5, 0.5) } else { 0.0 } };
    for (p, o) in pts.chunks_exact(2).zip(out.chunks_exact_mut(4)) {
        let a = Ap { r, c, w: w as isize, x: p[0] as isize, y: p[1] as isize, half: half as isize };
        let (mut best, mut bx, mut by) = (-2f64, 0isize, 0isize);
        for dy in -ri..=ri { for dx in -ri..=ri { let z = a.zncc(dx, dy, cs); if z > best { best = z; bx = dx; by = dy; } } }
        let edge = bx.abs() == ri || by.abs() == ri;
        let c0 = a.zncc(bx, by, 1);
        let (mut fx, mut fy) = (bx as f64, by as f64);
        if !edge {
            fx += par(a.zncc(bx - 1, by, 1), c0, a.zncc(bx + 1, by, 1));
            fy += par(a.zncc(bx, by - 1, 1), c0, a.zncc(bx, by + 1, 1));
        }
        o[0] = fx; o[1] = fy; o[2] = (edge || c0 < 0.5) as u32 as f64; o[3] = c0;
    }
}

/// Median je elliptischem Ring von 1 px Breite. win = Ausschnitt ww × wh des Bilds mit Schrittweite st, dessen erster
/// Wert bei (x0, y0) liegt; Mitte (cx, cy), k1 = K + 1 Ringe.
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn rs_ell_profile(win: *const f32, ww: usize, wh: usize, x0: f64, y0: f64, st: f64, cx: f64, cy: f64, cs: f64, sn: f64, iq: f64, k1: usize, out: *mut f32) {
    let (win, out) = (sl(win, ww * wh), slm(out, k1));
    let mut ring = vec![u32::MAX; ww * wh];
    let mut cnt = vec![0usize; k1 + 1];
    let xs: Vec<f64> = (0..ww).map(|x| x0 + x as f64 * st - cx).collect();
    for y in 0..wh {
        let dy = y0 + y as f64 * st - cy;
        for (d, &dx) in ring[y * ww..(y + 1) * ww].iter_mut().zip(&xs) {
            let (u, v) = (dx * cs + dy * sn, (dy * cs - dx * sn) * iq);
            *d = (u * u + v * v).sqrt() as u32;
        }
    }
    for &k in &ring { if (k as usize) < k1 { cnt[k as usize + 1] += 1; } }
    for k in 0..k1 { cnt[k + 1] += cnt[k]; }
    let mut pos = cnt.clone();
    let mut buf = vec![0f32; cnt[k1]];
    for (&k, &v) in ring.iter().zip(win) { let k = k as usize; if k < k1 { buf[pos[k]] = v; pos[k] += 1; } }
    for k in 0..k1 {
        let c = &mut buf[cnt[k]..cnt[k + 1]];
        out[k] = if c.is_empty() { if k > 0 { out[k - 1] } else { 0.0 } } else { let m = c.len() >> 1; *c.select_nth_unstable_by(m, f32::total_cmp).1 };
    }
}
