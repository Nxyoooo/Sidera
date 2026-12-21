//! 2D-FFT (Radix 2) wie fft1/fft2 in 74_proc_extra.js, aber acht Zeilen bzw. Spalten gleichzeitig. Bitgleich:
//! Die Drehfaktoren entstehen durch dieselbe Rekursion; cos/sin der Stufen liefert JavaScript.
use crate::slm;

const B: usize = 8;

fn twiddles(n: usize, wr: &[f64], wi: &[f64]) -> Vec<Vec<(f64, f64)>> {
    let levels = n.trailing_zeros() as usize;
    (0..levels).map(|l| {
        let (mut cr, mut ci) = (1f64, 0f64);
        (0..1usize << l).map(|_| {
            let r = (cr, ci);
            let t = cr * wr[l] - ci * wi[l];
            ci = cr * wi[l] + ci * wr[l];
            cr = t;
            r
        }).collect()
    }).collect()
}

/// re/im: n × B Werte (B unabhängige Folgen nebeneinander)
fn batch(re: &mut [[f64; B]], im: &mut [[f64; B]], tw: &[Vec<(f64, f64)>], inv: bool) {
    let n = re.len();
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 { j ^= bit; bit >>= 1; }
        j ^= bit;
        if i < j { re.swap(i, j); im.swap(i, j); }
    }
    // Die kleinen Stufen laufen je Block von 128 Zeilen vollständig durch (bleibt im L1-Cache), erst dann die großen
    let small = tw.len().min(7);
    let bl = 1 << small;
    for (r, m) in re.chunks_exact_mut(bl).zip(im.chunks_exact_mut(bl)) { stages(r, m, &tw[..small]); }
    stages(re, im, &tw[small..]);
    if inv {
        let d = n as f64;
        for v in re.iter_mut().chain(im.iter_mut()) { for q in v { *q /= d; } }
    }
}
fn stages(re: &mut [[f64; B]], im: &mut [[f64; B]], tw: &[Vec<(f64, f64)>]) {
    for t in tw {
        let half = t.len();
        for (r, m) in re.chunks_exact_mut(2 * half).zip(im.chunks_exact_mut(2 * half)) {
            let (ra, rb) = r.split_at_mut(half);
            let (ia, ib) = m.split_at_mut(half);
            for (q, &(cr, ci)) in t.iter().enumerate() {
                let (ra, rb, ia, ib) = (&mut ra[q], &mut rb[q], &mut ia[q], &mut ib[q]);
                for l in 0..B {
                    let xr = rb[l] * cr - ib[l] * ci;
                    let xi = rb[l] * ci + ib[l] * cr;
                    rb[l] = ra[l] - xr;
                    ib[l] = ia[l] - xi;
                    ra[l] += xr;
                    ia[l] += xi;
                }
            }
        }
    }
}

fn axis(re: &mut [f64], im: &mut [f64], n: usize, lines: usize, step: usize, line_step: usize, tw: &[Vec<(f64, f64)>], inv: bool) {
    let (mut br, mut bi) = (vec![[0f64; B]; n], vec![[0f64; B]; n]);
    let mut l0 = 0;
    while l0 < lines {
        let m = B.min(lines - l0);
        for i in 0..n { for l in 0..m { let o = (l0 + l) * line_step + i * step; br[i][l] = re[o]; bi[i][l] = im[o]; } }
        batch(&mut br, &mut bi, tw, inv);
        for i in 0..n { for l in 0..m { let o = (l0 + l) * line_step + i * step; re[o] = br[i][l]; im[o] = bi[i][l]; } }
        l0 += m;
    }
}

/// axis: 0 = Zeilen, 1 = Spalten. wr/wi: cos/sin(±2π/len) für len = 2, 4, 8 … (mindestens log2 der Länge)
/// # Safety
/// Zeiger und Längen von der Brücke geprüft; w und h sind Zweierpotenzen
#[no_mangle]
pub unsafe extern "C" fn rs_fft2(re: *mut f64, im: *mut f64, w: usize, h: usize, wr: *const f64, wi: *const f64, inv: u32) {
    let (re, im) = (slm(re, w * h), slm(im, w * h));
    let lv = |n: usize| n.trailing_zeros() as usize;
    for (n, lines, step, ls) in [(w, h, 1, w), (h, w, w, 1)] {
        let tw = twiddles(n, crate::sl(wr, lv(n)), crate::sl(wi, lv(n)));
        axis(re, im, n, lines, step, ls, &tw, inv != 0);
    }
}
