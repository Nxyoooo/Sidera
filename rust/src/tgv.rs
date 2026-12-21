//! TGV²-Entrauschen (Chambolle–Pock) wie tgvCore in 72_proc_bg_noise.js, in f32 mit vier Pixeln gleichzeitig.
//! Dualer und primaler Schritt laufen zeilenweise verschränkt: Zeile y des dualen Schritts braucht nur die alten Werte
//! der Zeilen y und y+1, der primale Schritt nur die neuen dualen Werte bis y – das spart Speicherzugriffe.
use crate::simd::F4;
use crate::{sl, slm};

struct S { u: Vec<f32>, ub: Vec<f32>, w1: Vec<f32>, w2: Vec<f32>, wb1: Vec<f32>, wb2: Vec<f32>, p1: Vec<f32>, p2: Vec<f32>, q11: Vec<f32>, q22: Vec<f32>, q12: Vec<f32>, ka: Vec<f32>, kb: Vec<f32> }

impl S {
    fn dual(&mut self, i: usize, w: usize, lx: bool, ly: bool, a1: f32, a0: f32, sig: f32) {
        let gx = (if lx { self.ub[i + 1] - self.ub[i] } else { 0.0 }) - self.wb1[i];
        let gy = (if ly { self.ub[i + w] - self.ub[i] } else { 0.0 }) - self.wb2[i];
        let (mut a, mut b) = (self.p1[i] + sig * gx, self.p2[i] + sig * gy);
        let nr = (a * a + b * b).sqrt() / a1;
        if nr > 1.0 { a /= nr; b /= nr; }
        self.p1[i] = a; self.p2[i] = b;
        let e11 = if lx { self.wb1[i + 1] - self.wb1[i] } else { 0.0 };
        let e22 = if ly { self.wb2[i + w] - self.wb2[i] } else { 0.0 };
        let e12 = 0.5 * ((if ly { self.wb1[i + w] - self.wb1[i] } else { 0.0 }) + (if lx { self.wb2[i + 1] - self.wb2[i] } else { 0.0 }));
        let (mut c, mut d, mut e) = (self.q11[i] + sig * e11, self.q22[i] + sig * e22, self.q12[i] + sig * e12);
        let nq = (c * c + d * d + 2.0 * e * e).sqrt() / a0;
        if nq > 1.0 { c /= nq; d /= nq; e /= nq; }
        self.q11[i] = c; self.q22[i] = d; self.q12[i] = e;
    }
    #[allow(clippy::too_many_arguments)]
    fn primal(&mut self, i: usize, w: usize, lx: bool, ly: bool, fx: bool, fy: bool, tau: f32) {
        let g = |a: &[f32], c: bool, j: usize| if c { a[j] } else { 0.0 };
        let (l, o) = (i.wrapping_sub(1), i.wrapping_sub(w));
        let div = g(&self.p1, lx, i) - g(&self.p1, fx, l) + g(&self.p2, ly, i) - g(&self.p2, fy, o);
        let uo = self.u[i];
        let un = (uo + tau * div) * self.ka[i] + self.kb[i];
        self.u[i] = un; self.ub[i] = 2.0 * un - uo;
        let d1 = g(&self.q11, lx, i) - g(&self.q11, fx, l) + g(&self.q12, ly, i) - g(&self.q12, fy, o);
        let d2 = g(&self.q12, lx, i) - g(&self.q12, fx, l) + g(&self.q22, ly, i) - g(&self.q22, fy, o);
        let (wo, wn) = (self.w1[i], self.w1[i] + tau * (self.p1[i] + d1));
        self.w1[i] = wn; self.wb1[i] = 2.0 * wn - wo;
        let (wo, wn) = (self.w2[i], self.w2[i] + tau * (self.p2[i] + d2));
        self.w2[i] = wn; self.wb2[i] = 2.0 * wn - wo;
    }
}

/// lam: ein Wert je Pixel
pub fn tgv(f: &[f32], w: usize, h: usize, lam: &[f32], a1: f32, a0: f32, iters: usize, out: &mut [f32]) {
    let n = w * h;
    let z = || vec![0f32; n];
    let t = 1.0 / 12f64.sqrt();
    let (tau, sig) = (t as f32, t as f32);
    let ka: Vec<f32> = lam.iter().map(|&l| (1.0 / (1.0 + t * l as f64)) as f32).collect();
    let kb: Vec<f32> = lam.iter().zip(f).map(|(&l, &v)| (t * l as f64 * v as f64 / (1.0 + t * l as f64)) as f32).collect();
    let mut s = S { u: f.to_vec(), ub: f.to_vec(), w1: z(), w2: z(), wb1: z(), wb2: z(), p1: z(), p2: z(), q11: z(), q22: z(), q12: z(), ka, kb };
    let (ta, sg, two, half) = (F4::splat(tau), F4::splat(sig), F4::splat(2.0), F4::splat(0.5));
    let (a1v, a0v, a1q, a0q) = (F4::splat(a1), F4::splat(a0), F4::splat(a1 * a1), F4::splat(a0 * a0));
    let one = F4::splat(1.0);
    for _ in 0..iters {
        for y in 0..h {
            let (o, ly) = (y * w, y + 1 < h);
            let mut x = 0;
            if ly {
                // SAFETY: gelesen wird höchstens Index o + x + 4 (≤ o + w − 1) in Zeile y und derselbe Bereich in Zeile y+1 < h
                unsafe {
                    while x + 5 <= w {
                        let i = o + x;
                        let l = |a: &[f32], j: usize| { debug_assert!(j + 4 <= a.len()); F4::load(a.as_ptr().add(j)) };
                        let (u0, v1, v2) = (l(&s.ub, i), l(&s.wb1, i), l(&s.wb2, i));
                        let a = l(&s.p1, i) + sg * (l(&s.ub, i + 1) - u0 - v1);
                        let b = l(&s.p2, i) + sg * (l(&s.ub, i + w) - u0 - v2);
                        let s1 = a * a + b * b;
                        let k = s1.sel_gt(a1q, a1v.div(s1.sqrt()), one);
                        (a * k).store(s.p1.as_mut_ptr().add(i));
                        (b * k).store(s.p2.as_mut_ptr().add(i));
                        let c = l(&s.q11, i) + sg * (l(&s.wb1, i + 1) - v1);
                        let d = l(&s.q22, i) + sg * (l(&s.wb2, i + w) - v2);
                        let g = l(&s.q12, i) + sg * (half * ((l(&s.wb1, i + w) - v1) + (l(&s.wb2, i + 1) - v2)));
                        let s2 = c * c + d * d + two * g * g;
                        let k = s2.sel_gt(a0q, a0v.div(s2.sqrt()), one);
                        (c * k).store(s.q11.as_mut_ptr().add(i));
                        (d * k).store(s.q22.as_mut_ptr().add(i));
                        (g * k).store(s.q12.as_mut_ptr().add(i));
                        x += 4;
                    }
                }
            }
            while x < w { s.dual(o + x, w, x + 1 < w, ly, a1, a0, sig); x += 1; }
            s.primal(o, w, w > 1, ly, false, y > 0, tau);
            x = 1;
            if y > 0 && ly {
                // SAFETY: Indizes o + x − 1 … o + x + 3 (< o + w − 1) in Zeile y und dieselben in Zeile y−1 ≥ 0
                unsafe {
                    while x + 5 <= w {
                        let i = o + x;
                        let l = |a: &[f32], j: usize| { debug_assert!(j + 4 <= a.len()); F4::load(a.as_ptr().add(j)) };
                        let (p1, p2, q12) = (l(&s.p1, i), l(&s.p2, i), l(&s.q12, i));
                        let div = p1 - l(&s.p1, i - 1) + p2 - l(&s.p2, i - w);
                        let uo = l(&s.u, i);
                        let un = (uo + ta * div) * l(&s.ka, i) + l(&s.kb, i);
                        un.store(s.u.as_mut_ptr().add(i));
                        (two * un - uo).store(s.ub.as_mut_ptr().add(i));
                        let d1 = l(&s.q11, i) - l(&s.q11, i - 1) + q12 - l(&s.q12, i - w);
                        let d2 = q12 - l(&s.q12, i - 1) + l(&s.q22, i) - l(&s.q22, i - w);
                        let (wo, wp) = (l(&s.w1, i), l(&s.w2, i));
                        let wn = wo + ta * (p1 + d1);
                        wn.store(s.w1.as_mut_ptr().add(i));
                        (two * wn - wo).store(s.wb1.as_mut_ptr().add(i));
                        let wn = wp + ta * (p2 + d2);
                        wn.store(s.w2.as_mut_ptr().add(i));
                        (two * wn - wp).store(s.wb2.as_mut_ptr().add(i));
                        x += 4;
                    }
                }
            }
            while x < w { s.primal(o + x, w, x + 1 < w, ly, true, y > 0, tau); x += 1; }
        }
    }
    out.copy_from_slice(&s.u);
}

/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_tgv(f: *const f32, w: usize, h: usize, lam: *const f32, a1: f32, a0: f32, iters: usize, out: *mut f32) {
    tgv(sl(f, w * h), w, h, sl(lam, w * h), a1, a0, iters, slm(out, w * h));
}
