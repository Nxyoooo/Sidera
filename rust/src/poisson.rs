//! Mehrgitter-Löser für ∇²u = f mit Neumann-Rand (poissonVCycle in 74_proc_extra.js, bitgleich)
use crate::{sl, slm};

#[inline(always)]
fn nb(u: &[f32], i: usize, x: usize, y: usize, w: usize, h: usize) -> (f64, f64) {
    let (mut s, mut n) = (0f64, 0f64);
    if x > 0 { s += u[i - 1] as f64; n += 1.0; }
    if x + 1 < w { s += u[i + 1] as f64; n += 1.0; }
    if y > 0 { s += u[i - w] as f64; n += 1.0; }
    if y + 1 < h { s += u[i + w] as f64; n += 1.0; }
    (s, n)
}

fn smooth(u: &mut [f32], f: &[f32], w: usize, h: usize, it: usize) {
    for _ in 0..it { for par in 0..2 { for y in 0..h {
        let mut x = (y + par) & 1;
        let edge = |u: &mut [f32], x: usize| { let i = y * w + x; let (s, n) = nb(u, i, x, y, w, h); if n > 0.0 { u[i] = ((s - f[i] as f64) / n) as f32; } };
        if y == 0 || y + 1 >= h || w < 4 { while x < w { edge(u, x); x += 2; } continue; }
        if x == 0 { edge(u, 0); x = 2; }
        let (up, rest) = u[(y - 1) * w..(y + 2) * w].split_at_mut(w);
        let (cur, dn) = rest.split_at_mut(w);
        let fr = &f[y * w..(y + 1) * w];
        while x + 1 < w {
            let s = cur[x - 1] as f64 + cur[x + 1] as f64 + up[x] as f64 + dn[x] as f64;
            cur[x] = ((s - fr[x] as f64) * 0.25) as f32;
            x += 2;
        }
        if x < w { edge(u, x); }
    } } }
}

fn vcycle(u: &mut [f32], f: &[f32], w: usize, h: usize) {
    if w <= 4 || h <= 4 { smooth(u, f, w, h, 60); return; }
    smooth(u, f, w, h, 3);
    let (cw, ch) = (w.div_ceil(2), h.div_ceil(2));
    let mut rc = vec![0f32; cw * ch];
    for y in 0..h {
        let c = &mut rc[(y >> 1) * cw..((y >> 1) + 1) * cw];
        for x in 0..w {
            let i = y * w + x;
            let (s, n) = nb(u, i, x, y, w, h);
            let r = (f[i] as f64 - (s - n * u[i] as f64)) as f32;
            c[x >> 1] = (c[x >> 1] as f64 + r as f64) as f32;
        }
    }
    let mut ec = vec![0f32; cw * ch];
    vcycle(&mut ec, &rc, cw, ch);
    vcycle(&mut ec, &rc, cw, ch);
    for y in 0..h {
        let e = &ec[(y >> 1) * cw..((y >> 1) + 1) * cw];
        for (x, v) in u[y * w..(y + 1) * w].iter_mut().enumerate() { *v = (*v as f64 + e[x >> 1] as f64) as f32; }
    }
    smooth(u, f, w, h, 3);
}

/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_poisson_vcycle(u: *mut f32, f: *const f32, w: usize, h: usize) {
    vcycle(slm(u, w * h), sl(f, w * h), w, h);
}
