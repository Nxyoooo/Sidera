//! Integration mit Pixel-Rejection (integrateImages/rejectSorted in 40_stack.js, bitgleich)
use crate::{sl, slm};

pub struct Opt { alg: u32, combine: u32, s_lo: f64, s_hi: f64, mm_lo: usize, mm_hi: usize, p_lo: f64, p_hi: f64, clip_lo: bool, range_lo: f64, clip_hi: bool, range_hi: f64 }

fn median(v: &[f64]) -> f64 { let n = v.len(); let k = n >> 1; if n & 1 == 1 { v[k] } else { 0.5 * (v[k - 1] + v[k]) } }
fn std(v: &[f64]) -> f64 {
    let n = v.len();
    let mut s = 0f64;
    for &x in v { s += x; }
    let m = s / n as f64;
    let mut q = 0f64;
    for &x in v { let d = x - m; q += d * d; }
    (q / (n.max(2) - 1) as f64).sqrt()
}

/// Ausreißergrenzen um eine Mitte: v[i] < lo(i) bzw. v[i] > hi(i) fällt weg
#[inline(always)]
fn shrink(v: &[f64], lo: usize, hi: usize, below: impl Fn(usize) -> f64, above: impl Fn(usize) -> f64) -> (usize, usize) {
    let (mut l, mut h) = (lo, hi);
    while l < h && v[l] < below(l) { l += 1; }
    while h > l && v[h - 1] > above(h - 1) { h -= 1; }
    (l, h)
}

pub fn reject(v: &[f64], o: &Opt, wb: &mut [f64]) -> (usize, usize) {
    let m = v.len();
    let (mut lo, mut hi) = (0, m);
    if m < 3 { return (lo, hi); }
    match o.alg {
        1 => { let nl = o.mm_lo.min(m - 1); return (nl, m - o.mm_hi.min(m - 1 - nl)); }
        2 => {
            let med = median(v);
            if med <= 0.0 { return (lo, hi); }
            while lo + 1 < hi && (med - v[lo]) / med > o.p_lo { lo += 1; }
            while hi > lo + 1 && (v[hi - 1] - med) / med > o.p_hi { hi -= 1; }
            return (lo, hi);
        }
        3..=5 => for _ in 0..20 {
            let n = hi - lo;
            if n < if o.alg == 5 { 4 } else { 3 } { break; }
            let (nl, nh);
            if o.alg == 5 {
                let (mut sx, mut sy, mut sxx, mut sxy) = (0f64, 0f64, 0f64, 0f64);
                for i in lo..hi { let x = i as f64; sx += x; sy += v[i]; sxx += x * x; sxy += x * v[i]; }
                let nf = n as f64;
                let den = nf * sxx - sx * sx;
                if den == 0.0 || den.is_nan() { break; }
                let b = (nf * sxy - sx * sy) / den;
                let a = (sy - b * sx) / nf;
                let mut ad = 0f64;
                for i in lo..hi { ad += (v[i] - (a + b * i as f64)).abs(); }
                let sd = ad / nf;
                if !(sd > 0.0) { break; }
                (nl, nh) = shrink(v, lo, hi, |i| a + b * i as f64 - o.s_lo * sd, |i| a + b * i as f64 + o.s_hi * sd);
            } else {
                let (mut med, mut sd) = (median(&v[lo..hi]), std(&v[lo..hi]));
                if !(sd > 0.0) { break; }
                if o.alg == 4 {
                    for _ in 0..10 {
                        let (t0, t1) = (med - 1.5 * sd, med + 1.5 * sd);
                        for (d, &x) in wb[..n].iter_mut().zip(&v[lo..hi]) { *d = if x < t0 { t0 } else if x > t1 { t1 } else { x }; }
                        med = median(&wb[..n]);
                        let ns = 1.134 * std(&wb[..n]);
                        let done = (ns - sd).abs() < 5e-4 * sd;
                        sd = ns;
                        if done { break; }
                    }
                    if !(sd > 0.0) { break; }
                }
                (nl, nh) = shrink(v, lo, hi, |_| med - o.s_lo * sd, |_| med + o.s_hi * sd);
            }
            if nl == lo && nh == hi { break; }
            lo = nl; hi = nh;
        },
        _ => return (lo, hi),
    }
    (lo, hi.max(lo + 1))
}

/// Ein Band aus m Pixeln: src = N × m (Bild für Bild). par: siehe Brücke (12 Werte), cnt: [niedrig, hoch, Bereich] wird erhöht.
/// # Safety
/// Zeiger und Längen von der Brücke geprüft; rej_l/rej_h dürfen 0 sein
#[no_mangle]
pub unsafe extern "C" fn rs_integrate(src: *const f32, n: usize, m: usize, a: *const f64, b: *const f64, wt: *const f64, par: *const f64, out: *mut f32, rej_l: *mut f32, rej_h: *mut f32, cnt: *mut f64) {
    let (src, a, b, wt, p, out, cnt) = (sl(src, n * m), sl(a, n), sl(b, n), sl(wt, n), sl(par, 12), slm(out, m), slm(cnt, 3));
    let mut maps = if rej_l.is_null() || rej_h.is_null() { None } else { Some((slm(rej_l, m), slm(rej_h, m))) };
    let o = Opt { alg: p[0] as u32, combine: p[1] as u32, s_lo: p[2], s_hi: p[3], mm_lo: p[4] as usize, mm_hi: p[5] as usize, p_lo: p[6], p_hi: p[7], clip_lo: p[8] != 0.0, range_lo: p[9], clip_hi: p[10] != 0.0, range_hi: p[11] };
    let mut q: Vec<(f64, f64)> = Vec::with_capacity(n);
    let (mut v, mut wb) = (vec![0f64; n], vec![0f64; n]);
    for px in 0..m {
        q.clear();
        let (mut cl, mut ch) = (0usize, 0usize);
        for k in 0..n {
            let raw = src[k * m + px] as f64;
            if o.clip_lo && raw <= o.range_lo { cl += 1; continue; }
            if o.clip_hi && raw >= o.range_hi { ch += 1; continue; }
            q.push((raw * a[k] + b[k], wt[k]));
        }
        let c = q.len();
        if c == 0 { out[px] = 0.0; cnt[2] += n as f64; if let Some((l, h)) = &mut maps { l[px] = 0.0; h[px] = 0.0; } continue; }
        // stabil wie das Einfügesortieren in JS; bei vielen Bildern ohne dessen quadratischen Aufwand
        if c <= 24 {
            for i in 1..c { let x = q[i]; let mut j = i; while j > 0 && q[j - 1].0 > x.0 { q[j] = q[j - 1]; j -= 1; } q[j] = x; }
        } else { q.sort_by(|x, y| x.0.partial_cmp(&y.0).unwrap_or(std::cmp::Ordering::Equal)); }
        for (d, s) in v.iter_mut().zip(&q) { *d = s.0; }
        let (lo, hi) = reject(&v[..c], &o, &mut wb);
        out[px] = (match o.combine {
            1 => median(&v[lo..hi]),
            2 => v[lo],
            3 => v[hi - 1],
            _ => {
                let (mut s, mut sw) = (0f64, 0f64);
                for &(x, w) in &q[lo..hi] { s += x * w; sw += w; }
                if sw > 0.0 { s / sw } else { median(&v[lo..hi]) }
            }
        }) as f32;
        cnt[0] += lo as f64; cnt[1] += (c - hi) as f64; cnt[2] += (cl + ch) as f64;
        if let Some((l, h)) = &mut maps { l[px] = ((lo + cl) as f64 / n as f64) as f32; h[px] = ((c - hi + ch) as f64 / n as f64) as f32; }
    }
}
