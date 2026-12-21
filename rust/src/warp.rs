//! Affine Abbildung mit bilinearer, bikubischer oder Lanczos-3-Abtastung (warpAffine in 10_core.js)
use crate::{sl, slm};

fn cubic(t: f64) -> f64 {
    let a = -0.5;
    let t = t.abs();
    if t < 1.0 { ((a + 2.0) * t - (a + 3.0)) * t * t + 1.0 } else if t < 2.0 { ((a * t - 5.0 * a) * t + 8.0 * a) * t - 4.0 * a } else { 0.0 }
}
fn lanczos3(t: f64) -> f64 {
    let t = t.abs();
    if t < 1e-8 { return 1.0; }
    if t >= 3.0 { return 0.0; }
    let p = std::f64::consts::PI * t;
    3.0 * p.sin() * (p / 3.0).sin() / (p * p)
}

pub struct Src<'a> { pub d: &'a [f32], pub w: usize, pub h: usize, pub nc: usize }

fn kernel<const N: usize>(s: &Src, t: &[f64], ow: usize, y0: usize, y1: usize, fill: f32, wf: fn(f64) -> f64, out: &mut [f32]) {
    let (w, h, np, r) = (s.w, s.h, s.w * s.h, N / 2);
    let rows = y1 - y0;
    let cl = |v: f64, n: usize| v.max(0.0).min((n - 1) as f64) as usize;
    for y in y0..y1 {
        for x in 0..ow {
            let (xf, yf, o) = (x as f64, y as f64, (y - y0) * ow + x);
            let sx = t[0] * xf + t[1] * yf + t[2];
            let sy = t[3] * xf + t[4] * yf + t[5];
            if sx < -0.5 || sy < -0.5 || sx > w as f64 - 0.5 || sy > h as f64 - 0.5 || sx.is_nan() || sy.is_nan() {
                for k in 0..s.nc { out[k * rows * ow + o] = fill; }
                continue;
            }
            let (x0, y0f) = (sx.floor(), sy.floor());
            let (fx, fy) = (sx - x0, sy - y0f);
            let (mut wx, mut wy, mut ix, mut iy) = ([0f64; N], [0f64; N], [0usize; N], [0usize; N]);
            let (mut swx, mut swy) = (0f64, 0f64);
            for i in 0..N {
                let q = i as f64 - r as f64 + 1.0;
                wx[i] = wf(fx - q); swx += wx[i];
                wy[i] = wf(fy - q); swy += wy[i];
                ix[i] = cl(x0 + q, w);
                iy[i] = cl(y0f + q, h) * w;
            }
            let norm = 1.0 / (swx * swy);
            let inner = ix[N - 1] - ix[0] == N - 1;
            for k in 0..s.nc {
                let ch = &s.d[k * np..(k + 1) * np];
                let mut v = 0f64;
                for j in 0..N {
                    let mut rs = 0f64;
                    if inner {
                        let q = &ch[iy[j] + ix[0]..iy[j] + ix[0] + N];
                        for i in 0..N { rs += wx[i] * q[i] as f64; }
                    } else {
                        for i in 0..N { rs += wx[i] * ch[iy[j] + ix[i]] as f64; }
                    }
                    v += wy[j] * rs;
                }
                v *= norm;
                let p = [ch[iy[r - 1] + ix[r - 1]], ch[iy[r - 1] + ix[r]], ch[iy[r] + ix[r - 1]], ch[iy[r] + ix[r]]];
                let mn = p[0].min(p[1]).min(p[2].min(p[3])) as f64;
                let mx = p[0].max(p[1]).max(p[2].max(p[3])) as f64;
                out[k * rows * ow + o] = (if v < mn { mn } else if v > mx { mx } else { v }) as f32;
            }
        }
    }
}

fn bilinear(s: &Src, t: &[f64], ow: usize, y0: usize, y1: usize, fill: f32, out: &mut [f32]) {
    let (w, h, np, rows) = (s.w, s.h, s.w * s.h, y1 - y0);
    let cl = |v: f64, n: usize| v.max(0.0).min((n - 1) as f64) as usize;
    for y in y0..y1 {
        for x in 0..ow {
            let (xf, yf, o) = (x as f64, y as f64, (y - y0) * ow + x);
            let sx = t[0] * xf + t[1] * yf + t[2];
            let sy = t[3] * xf + t[4] * yf + t[5];
            let ok = sx >= -0.5 && sy >= -0.5 && sx <= w as f64 - 0.5 && sy <= h as f64 - 0.5;
            let (xb, yb) = (sx.floor(), sy.floor());
            let (fx, fy) = (sx - xb, sy - yb);
            let (xa, xc, ya, yc) = (cl(xb, w), cl(xb + 1.0, w), cl(yb, h) * w, cl(yb + 1.0, h) * w);
            for k in 0..s.nc {
                let c = &s.d[k * np..(k + 1) * np];
                let v = if ok {
                    ((c[ya + xa] as f64 * (1.0 - fx) + c[ya + xc] as f64 * fx) * (1.0 - fy) + (c[yc + xa] as f64 * (1.0 - fx) + c[yc + xc] as f64 * fx) * fy) as f32
                } else { fill };
                out[k * rows * ow + o] = if v.is_nan() { fill } else { v };
            }
        }
    }
}

/// Zeilen y0..y1 des Zielbilds; `out` = nc × (y1−y0) × ow. mode: 1 bilinear, 2 bikubisch, 3 Lanczos-3
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_warp(src: *const f32, w: usize, h: usize, nc: usize, t: *const f64, ow: usize, y0: usize, y1: usize, mode: u32, fill: f32, out: *mut f32) {
    let s = Src { d: sl(src, w * h * nc), w, h, nc };
    let (t, o) = (sl(t, 6), slm(out, nc * (y1 - y0) * ow));
    match mode {
        1 => bilinear(&s, t, ow, y0, y1, fill, o),
        2 => kernel::<4>(&s, t, ow, y0, y1, fill, cubic, o),
        _ => kernel::<6>(&s, t, ow, y0, y1, fill, lanczos3, o),
    }
}
