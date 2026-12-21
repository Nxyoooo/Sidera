//! Faltung, Boxfilter, B3-Spline-Glättung, Flächenmittelung (Gegenstücke in 10_core.js, bitgleich)
use crate::simd::D2;
use crate::{mirror, sl, slm};

fn symmetric(k: &[f32]) -> bool {
    k.len() & 1 == 1 && (0..k.len() / 2).all(|j| k[j] == k[k.len() - 1 - j])
}

/// out[x] = Σ_j k_j · (paarweise) über einen Zeilenpuffer; `row` hat Länge w + 2·r
fn hrow(row: &[f64], k: &[f32], sym: bool, out: &mut [f32]) {
    let (w, n) = (out.len(), k.len());
    assert!(row.len() + 1 >= w + n);
    let r = n / 2;
    let (rp, op) = (row.as_ptr(), out.as_mut_ptr());
    let mut x = 0;
    // SAFETY: gelesen wird row[x .. x+n+8), geschrieben out[x .. x+8) – beides durch assert und Schleifengrenzen gedeckt
    unsafe {
        while x + 8 <= w {
            let mut a = [D2::splat(0.0); 4];
            if sym {
                let c = D2::splat(k[r] as f64);
                for (q, v) in a.iter_mut().enumerate() { *v = c * D2::load(rp.add(x + r + 2 * q)); }
                for j in 1..=r {
                    let c = D2::splat(k[r + j] as f64);
                    let (l, h) = (rp.add(x + r - j), rp.add(x + r + j));
                    for (q, v) in a.iter_mut().enumerate() { *v = *v + c * (D2::load(l.add(2 * q)) + D2::load(h.add(2 * q))); }
                }
            } else {
                for (i, &kv) in k.iter().enumerate() {
                    let (c, p) = (D2::splat(kv as f64), rp.add(x + i));
                    for (q, v) in a.iter_mut().enumerate() { *v = *v + c * D2::load(p.add(2 * q)); }
                }
            }
            for (q, v) in a.iter().enumerate() { v.store_f32(op.add(x + 2 * q)); }
            x += 8;
        }
    }
    while x < w {
        let mut s;
        if sym {
            s = k[r] as f64 * row[x + r];
            for j in 1..=r { s += k[r + j] as f64 * (row[x + r - j] + row[x + r + j]); }
        } else {
            s = 0.0;
            for (i, &kv) in k.iter().enumerate() { s += kv as f64 * row[x + i]; }
        }
        out[x] = s as f32;
        x += 1;
    }
}

/// acc += k · a  (b = None) bzw. k · (a + b)
#[inline(always)]
fn axpy(acc: &mut [f64], k: f64, a: &[f32], b: Option<&[f32]>) {
    let w = acc.len();
    let a = &a[..w];
    match b {
        Some(b) => { let b = &b[..w]; for x in 0..w { acc[x] += k * (a[x] as f64 + b[x] as f64); } }
        None => for x in 0..w { acc[x] += k * a[x] as f64; },
    }
}

pub fn convolve_sep(src: &[f32], w: usize, h: usize, kx: &[f32], ky: &[f32], out: &mut [f32]) {
    let (rx, ry) = (kx.len() / 2, ky.len() / 2);
    let (sx, sy) = (symmetric(kx), symmetric(ky));
    let mut tmp = vec![0f32; w * h];
    let mut row = vec![0f64; w + 2 * rx];
    for (s, t) in src.chunks_exact(w).zip(tmp.chunks_exact_mut(w)) {
        for i in 0..rx {
            row[i] = s[mirror(i as isize - rx as isize, w)] as f64;
            row[rx + w + i] = s[mirror((w + i) as isize, w)] as f64;
        }
        for (d, &v) in row[rx..rx + w].iter_mut().zip(s) { *d = v as f64; }
        hrow(&row, kx, sx, t);
    }
    // senkrecht in schmalen Spaltenblöcken: der Akkumulator bleibt im L1-Cache
    let mut acc = [0f64; 256];
    let line = |y: isize, x0: usize, n: usize| { let o = mirror(y, h) * w + x0; &tmp[o..o + n] };
    for y in 0..h {
        let yi = y as isize;
        let mut x0 = 0;
        while x0 < w {
            let n = (w - x0).min(256);
            let a = &mut acc[..n];
            if sy {
                let c = ky[ry] as f64;
                for (d, &v) in a.iter_mut().zip(line(yi, x0, n)) { *d = c * v as f64; }
                for j in 1..=ry as isize { axpy(a, ky[ry + j as usize] as f64, line(yi - j, x0, n), Some(line(yi + j, x0, n))); }
            } else {
                a.fill(0.0);
                for (k, &kv) in ky.iter().enumerate() { axpy(a, kv as f64, line(yi + k as isize - ry as isize, x0, n), None); }
            }
            for (d, &v) in out[y * w + x0..y * w + x0 + n].iter_mut().zip(a.iter()) { *d = v as f32; }
            x0 += n;
        }
    }
}

/// Boxfilter waagerecht/senkrecht (senkrecht zeilenweise statt spaltenweise: gleiche Rechnung, aber ohne Cache-Sprünge)
pub fn box1d(src: &[f32], dst: &mut [f32], w: usize, h: usize, r: usize, horiz: bool) {
    let inv = 1.0 / (2 * r + 1) as f64;
    let ri = r as isize;
    if horiz {
        let idx: Vec<(u32, u32)> = (0..w as isize).map(|i| (mirror(i + ri + 1, w) as u32, mirror(i - ri, w) as u32)).collect();
        for (s, d) in src.chunks_exact(w).zip(dst.chunks_exact_mut(w)) {
            let mut acc = 0f64;
            for k in -ri..=ri { acc += s[mirror(k, w)] as f64; }
            for (v, &(a, b)) in d.iter_mut().zip(&idx) {
                *v = (acc * inv) as f32;
                acc += s[a as usize] as f64 - s[b as usize] as f64;
            }
        }
    } else {
        let row = |y: isize| { let o = mirror(y, h) * w; &src[o..o + w] };
        let mut acc = vec![0f64; w];
        for k in -ri..=ri { for (a, &v) in acc.iter_mut().zip(row(k)) { *a += v as f64; } }
        for y in 0..h {
            let (a, b) = (row(y as isize + ri + 1), row(y as isize - ri));
            let d = &mut dst[y * w..(y + 1) * w];
            for x in 0..w {
                d[x] = (acc[x] * inv) as f32;
                acc[x] += a[x] as f64 - b[x] as f64;
            }
        }
    }
}

pub fn b3_smooth(src: &[f32], w: usize, h: usize, s: usize, out: &mut [f32], tmp: &mut [f32]) {
    let s = s as isize;
    let f = |c: f32, a1: f32, b1: f32, a2: f32, b2: f32| (0.375 * c as f64 + 0.25 * (a1 as f64 + b1 as f64) + 0.0625 * (a2 as f64 + b2 as f64)) as f32;
    let e = (2 * s as usize).min(w);
    for (r, t) in src.chunks_exact(w).zip(tmp.chunks_exact_mut(w)) {
        let edge = |x: usize| { let i = x as isize; f(r[x], r[mirror(i - s, w)], r[mirror(i + s, w)], r[mirror(i - 2 * s, w)], r[mirror(i + 2 * s, w)]) };
        if w > 2 * e {
            for x in 0..e { t[x] = edge(x); }
            for x in w - e..w { t[x] = edge(x); }
            let (n, su) = (w - 2 * e, s as usize);
            let (c, a1, b1, a2, b2) = (&r[e..e + n], &r[e - su..e - su + n], &r[e + su..e + su + n], &r[..n], &r[2 * e..2 * e + n]);
            for (x, d) in t[e..e + n].iter_mut().enumerate() { *d = f(c[x], a1[x], b1[x], a2[x], b2[x]); }
        } else {
            for (x, d) in t.iter_mut().enumerate() { *d = edge(x); }
        }
    }
    for (y, o) in out.chunks_exact_mut(w).enumerate() {
        let y = y as isize;
        let l = |yy: isize| { let q = mirror(yy, h) * w; &tmp[q..q + w] };
        let (c, a1, b1, a2, b2) = (l(y), l(y - s), l(y + s), l(y - 2 * s), l(y + 2 * s));
        for x in 0..w { o[x] = f(c[x], a1[x], b1[x], a2[x], b2[x]); }
    }
}

pub fn convolve2d(src: &[f32], w: usize, h: usize, k: &[f32], kw: usize, kh: usize, out: &mut [f32]) {
    let (rx, ry) = (kw / 2, kh / 2);
    let mut acc = vec![0f64; w];
    let mut row = vec![0f32; w + kw];
    for y in 0..h {
        acc.fill(0.0);
        for j in 0..kh {
            let s = &src[mirror(y as isize + j as isize - ry as isize, h) * w..][..w];
            for (i, d) in row.iter_mut().enumerate() { *d = s[mirror(i as isize - rx as isize, w)]; }
            for i in 0..kw { axpy(&mut acc, k[j * kw + i] as f64, &row[i..i + w], None); }
        }
        for (d, &v) in out[y * w..(y + 1) * w].iter_mut().zip(&acc) { *d = v as f32; }
    }
}

pub fn resample_area(src: &[f32], w: usize, h: usize, nw: usize, nh: usize, out: &mut [f32]) {
    let mut tmp = vec![0f32; nw * h];
    let (sx, sy) = (w as f64 / nw as f64, h as f64 / nh as f64);
    let mut cov: Vec<f64> = Vec::new();
    let mut span = Vec::with_capacity(nw);
    for x in 0..nw {
        let x0 = x as f64 * sx; let x1 = x0 + sx;
        let (i0, i1) = (x0.floor() as usize, w.min(x1.ceil() as usize));
        span.push((i0, cov.len(), i1.saturating_sub(i0)));
        for i in i0..i1 { cov.push((((i + 1) as f64).min(x1) - (i as f64).max(x0)).max(0.0) / sx); }
    }
    for (s, d) in src.chunks_exact(w).zip(tmp.chunks_exact_mut(nw)) {
        for (v, &(i0, c0, n)) in d.iter_mut().zip(&span) {
            let mut a = 0f64;
            for (&p, &c) in s[i0..i0 + n].iter().zip(&cov[c0..c0 + n]) { a += p as f64 * c; }
            *v = a as f32;
        }
    }
    out.fill(0.0);
    for y in 0..nh {
        let y0 = y as f64 * sy; let y1 = y0 + sy;
        let d = &mut out[y * nw..(y + 1) * nw];
        for j in y0.floor() as usize..h.min(y1.ceil() as usize) {
            let c = (((j + 1) as f64).min(y1) - (j as f64).max(y0)) / sy;
            if c <= 0.0 { continue; }
            for (v, &t) in d.iter_mut().zip(&tmp[j * nw..(j + 1) * nw]) { *v = (*v as f64 + t as f64 * c) as f32; }
        }
    }
}

/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_convolve_sep(src: *const f32, w: usize, h: usize, kx: *const f32, nx: usize, ky: *const f32, ny: usize, out: *mut f32) {
    convolve_sep(sl(src, w * h), w, h, sl(kx, nx), sl(ky, ny), slm(out, w * h));
}
/// Drei Boxdurchgänge je Richtung (großes σ in gaussBlur); `a` = Eingabe und Ergebnis, `b` = Hilfsspeicher
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_box3(a: *mut f32, b: *mut f32, w: usize, h: usize, r0: usize, r1: usize, r2: usize) {
    let (a, b) = (slm(a, w * h), slm(b, w * h));
    for r in [r0, r1, r2] { box1d(a, b, w, h, r, true); box1d(b, a, w, h, r, false); }
}
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_box1d(src: *const f32, dst: *mut f32, w: usize, h: usize, r: usize, horiz: u32) {
    box1d(sl(src, w * h), slm(dst, w * h), w, h, r, horiz != 0);
}
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_b3(src: *const f32, w: usize, h: usize, s: usize, out: *mut f32, tmp: *mut f32) {
    b3_smooth(sl(src, w * h), w, h, s, slm(out, w * h), slm(tmp, w * h));
}
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_convolve2d(src: *const f32, w: usize, h: usize, k: *const f32, kw: usize, kh: usize, out: *mut f32) {
    convolve2d(sl(src, w * h), w, h, sl(k, kw * kh), kw, kh, slm(out, w * h));
}
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_resample_area(src: *const f32, w: usize, h: usize, nw: usize, nh: usize, out: *mut f32) {
    resample_area(sl(src, w * h), w, h, nw, nh, slm(out, nw * nh));
}
