//! Kleines U-Net von Acies, Lenis und Caelum (nnCore in 84_ai_engine.js): Vorwärtsrechnung, Faltung und
//! Gewichtsgradient für das KI-Labor. f32 mit vier Werten gleichzeitig.
//! Tensoren liegen wie in JS planar mit 1 Pixel Nullrand: c Ebenen zu (h+2) × (w+2).
use crate::simd::F4;
use crate::{sl, slm};

pub struct T { c: usize, h: usize, w: usize, d: Vec<f32> }
impl T {
    fn new(c: usize, h: usize, w: usize) -> T { T { c, h, w, d: vec![0f32; c * (h + 2) * (w + 2)] } }
    fn s(&self) -> usize { self.w + 2 }
    fn row(&self, c: usize, r: usize) -> &[f32] { let (s, o) = (self.s(), (c * (self.h + 2) + r + 1) * (self.w + 2) + 1); &self.d[o..o + s - 2] }
    fn row_mut(&mut self, c: usize, r: usize) -> &mut [f32] { let (s, o) = (self.s(), (c * (self.h + 2) + r + 1) * (self.w + 2) + 1); &mut self.d[o..o + s - 2] }
}

/// Gewichte einer 3×3-Schicht, je zwei Ausgabekanäle verschränkt: [o/2][i][k][o&1]
pub struct Layer { ci: usize, co: usize, w: Vec<f32>, b: Vec<f32>, wino: Vec<f32> }
impl Layer {
    /// wr: [o][i][9] wie Ly.Wr in JS
    pub fn new(ci: usize, co: usize, wr: &[f32], b: &[f32]) -> Layer {
        assert!(wr.len() == ci * co * 9 && b.len() == co);
        let mut w = vec![0f32; co.div_ceil(2) * ci * 18];
        for o in 0..co { for i in 0..ci { for k in 0..9 { w[((o / 2) * ci + i) * 18 + 2 * k + (o & 1)] = wr[(o * ci + i) * 9 + k]; } } }
        Layer { ci, co, w, b: b.to_vec(), wino: Vec::new() }
    }
    /// Gewichte für Winograd F(4×4, 3×3) vorab umrechnen: [36][o/4][i][4]
    pub fn with_wino(mut self, wr: &[f32]) -> Layer {
        const G: [[f64; 3]; 6] = [[0.25, 0.0, 0.0], [-1.0 / 6.0; 3], [-1.0 / 6.0, 1.0 / 6.0, -1.0 / 6.0], [1.0 / 24.0, 1.0 / 12.0, 1.0 / 6.0], [1.0 / 24.0, -1.0 / 12.0, 1.0 / 6.0], [0.0, 0.0, 1.0]];
        let (ci, q) = (self.ci, self.co.div_ceil(4));
        self.wino = vec![0f32; 36 * q * ci * 4];
        for o in 0..self.co { for i in 0..ci {
            let k = &wr[(o * ci + i) * 9..][..9];
            for a in 0..6 { for b in 0..6 {
                let mut s = 0f64;
                for r in 0..3 { for c in 0..3 { s += G[a][r] * G[b][c] * k[3 * r + c] as f64; } }
                self.wino[(((a * 6 + b) * q + o / 4) * ci + i) * 4 + (o & 3)] = s as f32;
            } }
        } }
        self
    }
}

/// Zwei Ausgabekanäle, N·4 Pixel. p: gepackte Zeilen [i][3][s], w: [i][9][2]
/// # Safety
/// p enthält ci·3·s Werte ab Spalte j mit mindestens 4N + 2 lesbaren Werten je Zeile, w enthält ci·18 Werte
#[inline(always)]
unsafe fn kernel<const N: usize>(p: *const f32, s: usize, ci: usize, w: *const f32, b0: f32, b1: f32) -> ([F4; N], [F4; N]) {
    let (mut a, mut c) = ([F4::splat(b0); N], [F4::splat(b1); N]);
    let mut wp = w;
    for i in 0..ci {
        for r in 0..3 {
            let q = p.add((3 * i + r) * s);
            for x in 0..3 {
                let (w0, w1) = (F4::load_splat(wp), F4::load_splat(wp.add(1)));
                wp = wp.add(2);
                for n in 0..N {
                    let v = F4::load(q.add(x + 4 * n));
                    a[n] = a[n] + v * w0;
                    c[n] = c[n] + v * w1;
                }
            }
        }
    }
    (a, c)
}

/// x: Tensor mit Rand (ci Ebenen), y: Tensor mit Rand (co Ebenen); slope: LeakyReLU am Ausgang
pub fn conv(x: &[f32], h: usize, w: usize, l: &Layer, slope: Option<f32>, y: &mut [f32]) {
    let (s, pl) = (w + 2, (h + 2) * (w + 2));
    assert!(x.len() == l.ci * pl && y.len() == l.co * pl);
    let sp = s + 4; // Platz für die auf vier aufgerundete letzte Gruppe
    let mut pk = vec![0f32; l.ci * 3 * sp];
    let mut line = [vec![0f32; w + 4], vec![0f32; w + 4]];
    let (zero, sl4) = (F4::splat(0.0), F4::splat(slope.unwrap_or(1.0)));
    let act = |v: F4| if slope.is_some() { v.sel_gt(zero, v, v * sl4) } else { v };
    for r in 0..h {
        for i in 0..l.ci { for k in 0..3 { pk[(3 * i + k) * sp..][..s].copy_from_slice(&x[i * pl + (r + k) * s..][..s]); } }
        for o in (0..l.co).step_by(2) {
            let wt = &l.w[(o / 2) * l.ci * 18..][..l.ci * 18];
            let (b0, b1) = (l.b[o], if o + 1 < l.co { l.b[o + 1] } else { 0.0 });
            let mut j = 0;
            // SAFETY: je Zeile sind sp = w + 6 Werte gepackt; gelesen wird bis j + 4N + 2 ≤ w + 3 + 2, geschrieben bis j + 4N ≤ w + 3
            unsafe {
                let (l0, l1) = (line[0].as_mut_ptr(), line[1].as_mut_ptr());
                while j + 16 <= w {
                    let (a, c) = kernel::<4>(pk.as_ptr().add(j), sp, l.ci, wt.as_ptr(), b0, b1);
                    for n in 0..4 { act(a[n]).store(l0.add(j + 4 * n)); act(c[n]).store(l1.add(j + 4 * n)); }
                    j += 16;
                }
                while j < w {
                    let (a, c) = kernel::<1>(pk.as_ptr().add(j), sp, l.ci, wt.as_ptr(), b0, b1);
                    act(a[0]).store(l0.add(j)); act(c[0]).store(l1.add(j));
                    j += 4;
                }
            }
            for (q, ln) in line.iter().enumerate() { if o + q < l.co { y[(o + q) * pl + (r + 1) * s + 1..][..w].copy_from_slice(&ln[..w]); } }
        }
    }
}

#[inline(always)]
fn bt(a: [F4; 6]) -> [F4; 6] {
    let (c2, c4, c5) = (F4::splat(2.0), F4::splat(4.0), F4::splat(5.0));
    let (p, q) = (a[4] - c4 * a[2], a[3] - c4 * a[1]);
    let (r, s) = (a[4] - a[2], c2 * (a[3] - a[1]));
    [c4 * a[0] - c5 * a[2] + a[4], p + q, p - q, r + s, r - s, c4 * a[1] - c5 * a[3] + a[5]]
}
#[inline(always)]
fn at(m: [F4; 6]) -> [F4; 4] {
    let (p, q, r, s) = (m[1] + m[2], m[1] - m[2], m[3] + m[4], m[3] - m[4]);
    [m[0] + p + r, q + F4::splat(2.0) * s, p + F4::splat(4.0) * r, q + F4::splat(8.0) * s + m[5]]
}

/// Wie `conv`, aber über Winograd F(4×4, 3×3): 2,25 statt 9 Multiplikationen je Pixel und Kanalpaar.
/// Kachelzeilen zu 4 Bildzeilen; je vier Kacheln nebeneinander füllen einen Vektor.
fn conv_wino(x: &[f32], h: usize, w: usize, l: &Layer, slope: Option<f32>, y: &mut [f32]) {
    let (s, pl, ci, co) = (w + 2, (h + 2) * (w + 2), l.ci, l.co);
    assert!(x.len() == ci * pl && y.len() == co * pl && l.wino.len() == 36 * co.div_ceil(4) * ci * 4);
    let g = w.div_ceil(16); // Gruppen zu 4 Kacheln = 16 Pixel
    let (nt, sp) = (4 * g, 16 * g + 8);
    let z = F4::splat(0.0);
    let mut rows = vec![0f32; 6 * sp];
    let mut v = vec![0f32; 36 * ci * nt]; // [36][i][Kachel]
    let mut m = vec![0f32; 36 * co.div_ceil(4) * 4 * nt]; // [36][o][Kachel]
    let mut line = vec![0f32; 4 * 16 * g];
    let sl4 = F4::splat(slope.unwrap_or(1.0));
    for r0 in (0..h).step_by(4) {
        for i in 0..ci {
            for k in 0..6 {
                let d = &mut rows[k * sp..][..s];
                if r0 + k < h + 2 { d.copy_from_slice(&x[i * pl + (r0 + k) * s..][..s]); } else { d.fill(0.0); }
            }
            for q in 0..g {
                let mut t = [[z; 6]; 6];
                // SAFETY: gelesen wird je Zeile bis 16q + 4 + 12 + 4 ≤ 16g + 4 ≤ sp; geschrieben wird v[f·ci·nt + i·nt + 4q ..+4]
                unsafe {
                    for (k, tk) in t.iter_mut().enumerate() {
                        let p = rows.as_ptr().add(k * sp + 16 * q);
                        let a = F4::transpose(std::array::from_fn(|n| F4::load(p.add(4 * n))));
                        let b = F4::transpose(std::array::from_fn(|n| F4::load(p.add(4 * n + 4))));
                        *tk = bt([a[0], a[1], a[2], a[3], b[0], b[1]]);
                    }
                    for c in 0..6 {
                        let e = bt(std::array::from_fn(|k| t[k][c]));
                        for (k, e) in e.iter().enumerate() { e.store(v.as_mut_ptr().add(((k * 6 + c) * ci + i) * nt + 4 * q)); }
                    }
                }
            }
        }
        for f in 0..36 {
            let vf = &v[f * ci * nt..][..ci * nt];
            for o in 0..co.div_ceil(4) {
                let wt = &l.wino[(f * co.div_ceil(4) + o) * ci * 4..][..ci * 4];
                let mf = &mut m[(f * co.div_ceil(4) + o) * 4 * nt..][..4 * nt];
                let mut j = 0;
                // SAFETY: j + 4N ≤ nt; vf hat ci Zeilen zu nt Werten, mf vier, wt ci·4 Gewichte
                unsafe {
                    while j + 8 <= nt { gemm::<2>(vf.as_ptr().add(j), wt.as_ptr(), ci, nt, mf.as_mut_ptr().add(j)); j += 8; }
                    if j < nt { gemm::<1>(vf.as_ptr().add(j), wt.as_ptr(), ci, nt, mf.as_mut_ptr().add(j)); }
                }
            }
        }
        for o in 0..co {
            let b = F4::splat(l.b[o]);
            for q in 0..g {
                // SAFETY: m[(f·⌈co/4⌉·4 + o)·nt + 4q ..+4] und line[k·16g + 16q + 4n ..+4] liegen innerhalb der Puffer
                unsafe {
                    let e = |f: usize| F4::load(m.as_ptr().add((f * co.div_ceil(4) * 4 + o) * nt + 4 * q));
                    let t: [[F4; 4]; 6] = std::array::from_fn(|c| at(std::array::from_fn(|k| e(k * 6 + c))));
                    for k in 0..4 {
                        let u = at(std::array::from_fn(|c| t[c][k]));
                        let u = F4::transpose(u.map(|a| { let a = a + b; if slope.is_some() { a.sel_gt(z, a, a * sl4) } else { a } }));
                        for (n, a) in u.iter().enumerate() { a.store(line.as_mut_ptr().add(16 * (k * g + q) + 4 * n)); }
                    }
                }
            }
            for k in 0..4.min(h - r0) { y[o * pl + (r0 + k + 1) * s + 1..][..w].copy_from_slice(&line[16 * k * g..][..w]); }
        }
    }
}
/// vier Ausgabekanäle × 4N Kacheln: m = Σ_i w[i] · v[i]
/// # Safety
/// siehe Aufruf in conv_wino
#[inline(always)]
unsafe fn gemm<const N: usize>(v: *const f32, w: *const f32, ci: usize, nt: usize, m: *mut f32) {
    let mut a = [[F4::splat(0.0); N]; 4];
    for i in 0..ci {
        let x: [F4; N] = std::array::from_fn(|n| F4::load(v.add(i * nt + 4 * n)));
        for (o, a) in a.iter_mut().enumerate() {
            let k = F4::load_splat(w.add(4 * i + o));
            for n in 0..N { a[n] = a[n] + x[n] * k; }
        }
    }
    for (o, a) in a.iter().enumerate() { for (n, a) in a.iter().enumerate() { a.store(m.add(o * nt + 4 * n)); } }
}

/// Gradient nach Gewichten: gw[o][i][k] += Σ d·x, gb[o] += Σ d
pub fn conv_grad(x: &[f32], d: &[f32], ci: usize, co: usize, h: usize, w: usize, gw: &mut [f32], gb: &mut [f32]) {
    let (s, pl) = (w + 2, (h + 2) * (w + 2));
    assert!(x.len() == ci * pl && d.len() == co * pl && gw.len() == ci * co * 9 && gb.len() == co);
    for o in 0..co {
        let mut sb = 0f64;
        for r in 0..h { for &v in &d[o * pl + (r + 1) * s + 1..][..w] { sb += v as f64; } }
        gb[o] = (gb[o] as f64 + sb) as f32;
        for i in 0..ci {
            let mut g = [0f64; 9];
            for r in 0..h {
                let dr = &d[o * pl + (r + 1) * s + 1..][..w];
                let xr: [&[f32]; 3] = std::array::from_fn(|k| &x[i * pl + (r + k) * s..][..s]);
                let mut a = [F4::splat(0.0); 9];
                let mut j = 0;
                // SAFETY: j + 4 ≤ w, gelesen wird xr bis j + 2 + 4 ≤ w + 2 = s
                unsafe {
                    while j + 4 <= w {
                        let dv = F4::load(dr.as_ptr().add(j));
                        for k in 0..9 { a[k] = a[k] + dv * F4::load(xr[k / 3].as_ptr().add(j + k % 3)); }
                        j += 4;
                    }
                }
                for k in 0..9 {
                    for v in a[k].arr() { g[k] += v as f64; }
                    for q in j..w { g[k] += dr[q] as f64 * xr[k / 3][q + k % 3] as f64; }
                }
            }
            for (t, v) in gw[(o * ci + i) * 9..][..9].iter_mut().zip(g) { *t = (*t as f64 + v) as f32; }
        }
    }
}

fn pool(x: &T) -> T {
    let mut y = T::new(x.c, x.h / 2, x.w / 2);
    for c in 0..x.c { for r in 0..y.h {
        let (a, b) = (x.row(c, 2 * r), x.row(c, 2 * r + 1));
        for (j, d) in y.row_mut(c, r).iter_mut().enumerate() { *d = 0.25 * (a[2 * j] + a[2 * j + 1] + b[2 * j] + b[2 * j + 1]); }
    } }
    y
}
fn up_add(t: &T, s: T, slope: f32) -> T {
    let mut s = s;
    for c in 0..s.c { for r in 0..s.h {
        let u = t.row(c, r / 2);
        for (d, &v) in s.row_mut(c, r).chunks_mut(2).zip(u) { for q in d { let z = v + *q; *q = if z > 0.0 { z } else { z * slope }; } }
    } }
    s
}

/// layers in Rechenreihenfolge: je Stufe `enc` Faltungen, abwärts je Stufe `u` und `dec` Faltungen, zuletzt `out`
pub struct Net { levels: usize, enc: usize, dec: usize, slope: f32, layers: Vec<Layer> }
impl Net {
    pub fn run(&self, x: T) -> T {
        let mut it = self.layers.iter();
        let mut step = |h: &T, sl: Option<f32>| { let l = it.next().expect("Schicht fehlt"); assert!(l.ci == h.c); let mut y = T::new(l.co, h.h, h.w); conv_wino(&h.d, h.h, h.w, l, sl, &mut y.d); y };
        let sl = Some(self.slope);
        let mut skips = Vec::new();
        let mut h = T { c: x.c, h: x.h, w: x.w, d: x.d.clone() };
        for l in 0..self.levels {
            if l > 0 { h = pool(&h); }
            for _ in 0..self.enc { h = step(&h, sl); }
            if l + 1 < self.levels { skips.push(T { c: h.c, h: h.h, w: h.w, d: h.d.clone() }); }
        }
        for _ in 1..self.levels {
            let t = step(&h, None);
            h = up_add(&t, skips.pop().expect("Stufe fehlt"), self.slope);
            for _ in 0..self.dec { h = step(&h, sl); }
        }
        let mut y = step(&h, None);
        let pl = (y.h + 2) * (y.w + 2);
        for c in 0..y.c { for (d, &v) in y.d[c * pl..(c + 1) * pl].iter_mut().zip(&x.d[c * pl..(c + 1) * pl]) { *d += v; } }
        y
    }
}

/// Netz anlegen. dims: je Schicht ci, co; flat: je Schicht Wr ([o][i][9]) und dann b. 0 = unpassende Größen
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_nn_new(levels: usize, enc: usize, dec: usize, slope: f32, dims: *const u32, nl: usize, flat: *const f32, nf: usize) -> *mut Net {
    let (dims, flat) = (sl(dims, 2 * nl), sl(flat, nf));
    if levels == 0 || nl != levels * enc + (levels - 1) * (1 + dec) + 1 { return std::ptr::null_mut(); }
    let mut o = 0;
    let mut layers = Vec::with_capacity(nl);
    for q in dims.chunks_exact(2) {
        let (ci, co) = (q[0] as usize, q[1] as usize);
        let n = ci * co * 9;
        if o + n + co > nf { return std::ptr::null_mut(); }
        layers.push(Layer::new(ci, co, &flat[o..o + n], &flat[o + n..o + n + co]).with_wino(&flat[o..o + n]));
        o += n + co;
    }
    if o != nf { return std::ptr::null_mut(); }
    Box::into_raw(Box::new(Net { levels, enc, dec, slope, layers }))
}
/// # Safety
/// `n` stammt von rs_nn_new und wird danach nicht mehr benutzt
#[no_mangle]
pub unsafe extern "C" fn rs_nn_free(n: *mut Net) { if !n.is_null() { drop(Box::from_raw(n)); } }
/// x: cin × h × w ohne Rand → y: cout × h × w
/// # Safety
/// Zeiger und Längen von der Brücke geprüft; h und w sind durch 2^(Stufen−1) teilbar
#[no_mangle]
pub unsafe extern "C" fn rs_nn_run(n: *const Net, x: *const f32, cin: usize, h: usize, w: usize, y: *mut f32, cout: usize) {
    let (x, y) = (sl(x, cin * h * w), slm(y, cout * h * w));
    let mut t = T::new(cin, h, w);
    for c in 0..cin { for r in 0..h { t.row_mut(c, r).copy_from_slice(&x[(c * h + r) * w..][..w]); } }
    let r = (*n).run(t);
    assert!(r.c == cout);
    for c in 0..cout { for q in 0..h { y[(c * h + q) * w..][..w].copy_from_slice(r.row(c, q)); } }
}
/// einzelne Faltung auf Tensoren mit Rand (Training)
/// # Safety
/// Zeiger und Längen von der Brücke geprüft
#[no_mangle]
pub unsafe extern "C" fn rs_conv(x: *const f32, h: usize, w: usize, ci: usize, co: usize, wr: *const f32, b: *const f32, act: u32, slope: f32, y: *mut f32) {
    let pl = (h + 2) * (w + 2);
    let l = Layer::new(ci, co, sl(wr, ci * co * 9), sl(b, co));
    let y = slm(y, co * pl);
    y.fill(0.0);
    conv(sl(x, ci * pl), h, w, &l, if act != 0 { Some(slope) } else { None }, y);
}
/// # Safety
/// Zeiger und Längen von der Brücke geprüft; gw/gb werden erhöht
#[no_mangle]
pub unsafe extern "C" fn rs_conv_grad(x: *const f32, d: *const f32, ci: usize, co: usize, h: usize, w: usize, gw: *mut f32, gb: *mut f32) {
    let pl = (h + 2) * (w + 2);
    conv_grad(sl(x, ci * pl), sl(d, co * pl), ci, co, h, w, slm(gw, ci * co * 9), slm(gb, co));
}
