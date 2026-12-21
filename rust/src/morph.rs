//! Morphologie und Rangfilter (Gegenstücke in 10_core.js, bitgleich)
use crate::simd::F4;
use crate::{sl, slm};

#[inline(always)]
fn pick<const MAX: bool>(a: f32, b: f32) -> f32 { if MAX { if a > b { a } else { b } } else if a < b { a } else { b } }
#[inline(always)]
fn pick4<const MAX: bool>(a: F4, b: F4) -> F4 { if MAX { b.pmax(a) } else { b.pmin(a) } }

/// d[i] = pick(a[i], b[i]) für ganze Zeilen
fn rows<const MAX: bool>(a: &[f32], b: &[f32], d: &mut [f32]) {
    let n = d.len();
    let (a, b) = (&a[..n], &b[..n]);
    let mut i = 0;
    // SAFETY: i + 4 <= n, alle drei Slices haben Länge n
    unsafe { while i + 4 <= n { pick4::<MAX>(F4::load(a.as_ptr().add(i)), F4::load(b.as_ptr().add(i))).store(d.as_mut_ptr().add(i)); i += 4; } }
    while i < n { d[i] = pick::<MAX>(a[i], b[i]); i += 1; }
}

/// van Herk/Gil-Werman für eine Zeile
fn herk<const MAX: bool>(src: &[f32], a: usize, out: &mut [f32], pad: &mut [f32], g: &mut [f32], hh: &mut [f32]) {
    let n = src.len();
    if a == 0 { out[..n].copy_from_slice(src); return; }
    let (k, m) = (2 * a + 1, n + 2 * a);
    pad[..a].fill(src[0]); pad[a..a + n].copy_from_slice(src); pad[a + n..m].fill(src[n - 1]);
    for b in (0..m).step_by(k) {
        let e = (b + k).min(m);
        let mut v = pad[b]; g[b] = v;
        for i in b + 1..e { v = pick::<MAX>(v, pad[i]); g[i] = v; }
        v = pad[e - 1]; hh[e - 1] = v;
        for i in (b..e - 1).rev() { v = pick::<MAX>(v, pad[i]); hh[i] = v; }
    }
    rows::<MAX>(&hh[..n], &g[k - 1..k - 1 + n], &mut out[..n]);
}

fn square<const MAX: bool>(src: &[f32], w: usize, h: usize, r: usize, out: &mut [f32]) {
    let l = w + 2 * r + 2;
    let (mut pad, mut g, mut hh) = (vec![0f32; l], vec![0f32; l], vec![0f32; l]);
    let mut tmp = vec![0f32; w * h];
    for (s, t) in src.chunks_exact(w).zip(tmp.chunks_exact_mut(w)) { herk::<MAX>(s, r, t, &mut pad, &mut g, &mut hh); }
    // senkrecht: dieselbe Rechnung auf ganzen Zeilen, in Spaltenblöcken, damit g/hh in den Cache passen
    let (k, m) = (2 * r + 1, h + 2 * r);
    const B: usize = 128;
    let (mut g, mut hh) = (vec![0f32; m * B], vec![0f32; m * B]);
    let mut x0 = 0;
    while x0 < w {
        let n = B.min(w - x0);
        let line = |i: usize| { let y = i.saturating_sub(r).min(h - 1); &tmp[y * w + x0..y * w + x0 + n] };
        for i in 0..m {
            if i % k == 0 { g[i * B..i * B + n].copy_from_slice(line(i)); }
            else { let (p, q) = g.split_at_mut(i * B); rows::<MAX>(&p[(i - 1) * B..], line(i), &mut q[..n]); }
        }
        for i in (0..m).rev() {
            if i == m - 1 || (i + 1) % k == 0 { hh[i * B..i * B + n].copy_from_slice(line(i)); }
            else { let (p, q) = hh.split_at_mut((i + 1) * B); rows::<MAX>(&q[..n], line(i), &mut p[i * B..i * B + n]); }
        }
        for y in 0..h { rows::<MAX>(&hh[y * B..y * B + n], &g[(y + k - 1) * B..(y + k - 1) * B + n], &mut out[y * w + x0..y * w + x0 + n]); }
        x0 += n;
    }
}

/// beliebige Form über halbe Zeilenbreiten je dy (−1 = leer)
fn spans<const MAX: bool>(src: &[f32], w: usize, h: usize, r: usize, sp: &[i32], out: &mut [f32]) {
    let l = w.max(h) + 2 * r + 2;
    let (mut pad, mut g, mut hh, mut fr) = (vec![0f32; l], vec![0f32; l], vec![0f32; l], vec![0f32; w]);
    out.fill(if MAX { f32::NEG_INFINITY } else { f32::INFINITY });
    let mut distinct: Vec<i32> = Vec::new();
    for &a in sp { if a >= 0 && !distinct.contains(&a) { distinct.push(a); } }
    let ri = r as isize;
    let mut last = usize::MAX;
    let mut cache: Vec<Vec<f32>> = vec![vec![0f32; w]; distinct.len()];
    for sy in -ri..h as isize + ri {
        let q = sy.clamp(0, h as isize - 1) as usize;
        for (di, &a) in distinct.iter().enumerate() {
            if q != last { herk::<MAX>(&src[q * w..(q + 1) * w], a as usize, &mut fr, &mut pad, &mut g, &mut hh); cache[di].copy_from_slice(&fr); }
            for dy in -ri..=ri {
                if sp[(dy + ri) as usize] != a { continue; }
                let y = sy - dy;
                if y < 0 || y >= h as isize { continue; }
                let d = &mut out[y as usize * w..(y as usize + 1) * w];
                let c = &cache[di];
                let mut i = 0;
                // SAFETY: i + 4 <= w = Länge beider Zeilen. JS: „fr > out ? fr : out“
                unsafe { while i + 4 <= w { let o = F4::load(d.as_ptr().add(i)); pick4::<MAX>(F4::load(c.as_ptr().add(i)), o).store(d.as_mut_ptr().add(i)); i += 4; } }
                while i < w { d[i] = pick::<MAX>(c[i], d[i]); i += 1; }
            }
        }
        last = q;
    }
}

/// Vergleicher eines Batcher-Sortiernetzes für n Werte, beschränkt auf das, was für Rang k gebraucht wird
fn network(n: usize, k: usize) -> Vec<(u16, u16)> {
    let mut c = Vec::new();
    let mut p = 1;
    while p < n {
        let mut q = p;
        while q >= 1 {
            for j in (q % p..n.saturating_sub(q)).step_by(2 * q) {
                for i in 0..q.min(n - j - q) { if (i + j) / (2 * p) == (i + j + q) / (2 * p) { c.push(((i + j) as u16, (i + j + q) as u16)); } }
            }
            q /= 2;
        }
        p *= 2;
    }
    let mut live = vec![false; n];
    live[k] = true;
    let mut out: Vec<(u16, u16)> = c.into_iter().rev().filter(|&(a, b)| { let l = live[a as usize] || live[b as usize]; if l { live[a as usize] = true; live[b as usize] = true; } l }).collect();
    out.reverse();
    out
}

pub fn rank(src: &[f32], w: usize, h: usize, r: usize, sp: &[i32], k: usize, out: &mut [f32]) {
    let ri = r as isize;
    let mut off: Vec<(isize, isize)> = Vec::new();
    for dy in -ri..=ri { let a = sp[(dy + ri) as usize] as isize; for dx in -a..=a { off.push((dx, dy)); } }
    if off.is_empty() { return; }
    let lin: Vec<isize> = off.iter().map(|&(x, y)| y * w as isize + x).collect();
    let mut buf = vec![0f32; off.len()];
    assert!(k < off.len());
    let net = if off.len() <= 128 { network(off.len(), k) } else { Vec::new() };
    let fast = off.len() <= 128;
    let mut v = vec![F4::splat(0.0); off.len()];
    for y in 0..h {
        let inner = y >= r && y + r < h;
        let mut x = 0;
        while x < w {
            if inner && x >= r && x + r < w {
                let o = (y * w + x) as isize;
                if fast && x + 4 + r <= w {
                    // SAFETY: Nachbarn von x..x+3 liegen im Bild (x ≥ r, x + 3 + r < w, r ≤ y < h − r); Netzindizes < off.len()
                    unsafe {
                        for (d, &l) in v.iter_mut().zip(&lin) { *d = F4::load(src.as_ptr().offset(o + l)); }
                        for &(a, b) in &net { let (p, q) = (*v.get_unchecked(a as usize), *v.get_unchecked(b as usize)); *v.get_unchecked_mut(a as usize) = p.pmin(q); *v.get_unchecked_mut(b as usize) = p.pmax(q); }
                        v[k].store(out.as_mut_ptr().offset(o));
                    }
                    x += 4;
                    continue;
                }
                for (b, &l) in buf.iter_mut().zip(&lin) { *b = src[(o + l) as usize]; }
            } else {
                for (b, &(dx, dy)) in buf.iter_mut().zip(&off) {
                    let yy = (y as isize + dy).clamp(0, h as isize - 1) as usize;
                    *b = src[yy * w + (x as isize + dx).clamp(0, w as isize - 1) as usize];
                }
            }
            out[y * w + x] = *buf.select_nth_unstable_by(k, f32::total_cmp).1;
            x += 1;
        }
    }
}

/// # Safety
/// Zeiger und Längen von der Brücke geprüft (`sp`: 2r+1 Werte, nur bei square = 0 gelesen)
#[no_mangle]
pub unsafe extern "C" fn rs_morph(src: *const f32, w: usize, h: usize, max: u32, is_square: u32, r: usize, sp: *const i32, out: *mut f32) {
    let (s, o) = (sl(src, w * h), slm(out, w * h));
    match (is_square != 0, max != 0) {
        (true, true) => square::<true>(s, w, h, r, o),
        (true, false) => square::<false>(s, w, h, r, o),
        (false, true) => spans::<true>(s, w, h, r, sl(sp, 2 * r + 1), o),
        (false, false) => spans::<false>(s, w, h, r, sl(sp, 2 * r + 1), o),
    }
}
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_rank(src: *const f32, w: usize, h: usize, r: usize, sp: *const i32, k: usize, out: *mut f32) {
    rank(sl(src, w * h), w, h, r, sl(sp, 2 * r + 1), k, slm(out, w * h));
}
