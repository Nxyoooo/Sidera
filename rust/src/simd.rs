//! Kleine SIMD-Hülle: auf wasm32 echte 128-Bit-Befehle, sonst (cargo test) einfache Arrays.
use std::ops::{Add, Mul, Sub};

#[cfg(target_arch = "wasm32")]
mod imp {
    use core::arch::wasm32::*;
    #[derive(Clone, Copy)]
    pub struct F4(pub v128);
    #[derive(Clone, Copy)]
    pub struct D2(pub v128);
    impl F4 {
        #[inline(always)]
        pub fn splat(v: f32) -> Self { F4(f32x4_splat(v)) }
        /// # Safety
        /// `p[0..4]` lesbar
        #[inline(always)]
        pub unsafe fn load(p: *const f32) -> Self { F4(v128_load(p as *const v128)) }
        /// # Safety
        /// `p` lesbar
        #[inline(always)]
        pub unsafe fn load_splat(p: *const f32) -> Self { F4(v128_load32_splat(p as *const u32)) }
        /// # Safety
        /// `p[0..4]` schreibbar
        #[inline(always)]
        pub unsafe fn store(self, p: *mut f32) { v128_store(p as *mut v128, self.0) }
        #[inline(always)]
        pub fn sqrt(self) -> Self { F4(f32x4_sqrt(self.0)) }
        #[inline(always)]
        pub fn div(self, o: Self) -> Self { F4(f32x4_div(self.0, o.0)) }
        /// b < a ? b : a (NaN in b → a), wie der JS-Ausdruck
        #[inline(always)]
        pub fn pmin(self, b: Self) -> Self { F4(f32x4_pmin(self.0, b.0)) }
        #[inline(always)]
        pub fn pmax(self, b: Self) -> Self { F4(f32x4_pmax(self.0, b.0)) }
        /// Zeilen und Spalten von vier Vektoren vertauschen
        #[inline(always)]
        pub fn transpose(m: [Self; 4]) -> [Self; 4] {
            let (a, b) = (i32x4_shuffle::<0, 4, 1, 5>(m[0].0, m[1].0), i32x4_shuffle::<2, 6, 3, 7>(m[0].0, m[1].0));
            let (c, d) = (i32x4_shuffle::<0, 4, 1, 5>(m[2].0, m[3].0), i32x4_shuffle::<2, 6, 3, 7>(m[2].0, m[3].0));
            [F4(i64x2_shuffle::<0, 2>(a, c)), F4(i64x2_shuffle::<1, 3>(a, c)), F4(i64x2_shuffle::<0, 2>(b, d)), F4(i64x2_shuffle::<1, 3>(b, d))]
        }
        /// self > t ? a : b
        #[inline(always)]
        pub fn sel_gt(self, t: Self, a: Self, b: Self) -> Self { F4(v128_bitselect(a.0, b.0, f32x4_gt(self.0, t.0))) }
        #[inline(always)]
        pub fn arr(self) -> [f32; 4] { [f32x4_extract_lane::<0>(self.0), f32x4_extract_lane::<1>(self.0), f32x4_extract_lane::<2>(self.0), f32x4_extract_lane::<3>(self.0)] }
    }
    impl D2 {
        #[inline(always)]
        pub fn splat(v: f64) -> Self { D2(f64x2_splat(v)) }
        /// # Safety
        /// `p[0..2]` lesbar
        #[inline(always)]
        pub unsafe fn load(p: *const f64) -> Self { D2(v128_load(p as *const v128)) }
        /// auf f32 runden und zwei Werte schreiben
        /// # Safety
        /// `p[0..2]` schreibbar
        #[inline(always)]
        pub unsafe fn store_f32(self, p: *mut f32) { v128_store64_lane::<0>(f32x4_demote_f64x2_zero(self.0), p as *mut u64) }
        #[inline(always)]
        pub fn set(a: f64, b: f64) -> Self { D2(f64x2(a, b)) }
        #[inline(always)]
        pub fn arr(self) -> [f64; 2] { [f64x2_extract_lane::<0>(self.0), f64x2_extract_lane::<1>(self.0)] }
    }
    #[inline(always)]
    pub fn add4(a: F4, b: F4) -> F4 { F4(f32x4_add(a.0, b.0)) }
    #[inline(always)]
    pub fn sub4(a: F4, b: F4) -> F4 { F4(f32x4_sub(a.0, b.0)) }
    #[inline(always)]
    pub fn mul4(a: F4, b: F4) -> F4 { F4(f32x4_mul(a.0, b.0)) }
    #[inline(always)]
    pub fn add2(a: D2, b: D2) -> D2 { D2(f64x2_add(a.0, b.0)) }
    #[inline(always)]
    pub fn sub2(a: D2, b: D2) -> D2 { D2(f64x2_sub(a.0, b.0)) }
    #[inline(always)]
    pub fn mul2(a: D2, b: D2) -> D2 { D2(f64x2_mul(a.0, b.0)) }
}

#[cfg(not(target_arch = "wasm32"))]
#[allow(clippy::missing_safety_doc)]
mod imp {
    #[derive(Clone, Copy)]
    pub struct F4(pub [f32; 4]);
    #[derive(Clone, Copy)]
    pub struct D2(pub [f64; 2]);
    fn z4(a: F4, b: F4, f: impl Fn(f32, f32) -> f32) -> F4 { F4(std::array::from_fn(|i| f(a.0[i], b.0[i]))) }
    fn z2(a: D2, b: D2, f: impl Fn(f64, f64) -> f64) -> D2 { D2(std::array::from_fn(|i| f(a.0[i], b.0[i]))) }
    impl F4 {
        pub fn splat(v: f32) -> Self { F4([v; 4]) }
        pub unsafe fn load(p: *const f32) -> Self { F4(std::array::from_fn(|i| *p.add(i))) }
        pub unsafe fn load_splat(p: *const f32) -> Self { F4([*p; 4]) }
        pub unsafe fn store(self, p: *mut f32) { for i in 0..4 { *p.add(i) = self.0[i] } }
        pub fn sqrt(self) -> Self { F4(self.0.map(f32::sqrt)) }
        pub fn div(self, o: Self) -> Self { z4(self, o, |a, b| a / b) }
        pub fn pmin(self, b: Self) -> Self { z4(self, b, |a, b| if b < a { b } else { a }) }
        pub fn pmax(self, b: Self) -> Self { z4(self, b, |a, b| if a < b { b } else { a }) }
        pub fn sel_gt(self, t: Self, a: Self, b: Self) -> Self { F4(std::array::from_fn(|i| if self.0[i] > t.0[i] { a.0[i] } else { b.0[i] })) }
        pub fn arr(self) -> [f32; 4] { self.0 }
        pub fn transpose(m: [Self; 4]) -> [Self; 4] { std::array::from_fn(|i| F4(std::array::from_fn(|j| m[j].0[i]))) }
    }
    impl D2 {
        pub fn splat(v: f64) -> Self { D2([v; 2]) }
        pub unsafe fn load(p: *const f64) -> Self { D2([*p, *p.add(1)]) }
        pub unsafe fn store_f32(self, p: *mut f32) { *p = self.0[0] as f32; *p.add(1) = self.0[1] as f32 }
        pub fn set(a: f64, b: f64) -> Self { D2([a, b]) }
        pub fn arr(self) -> [f64; 2] { self.0 }
    }
    pub fn add4(a: F4, b: F4) -> F4 { z4(a, b, |a, b| a + b) }
    pub fn sub4(a: F4, b: F4) -> F4 { z4(a, b, |a, b| a - b) }
    pub fn mul4(a: F4, b: F4) -> F4 { z4(a, b, |a, b| a * b) }
    pub fn add2(a: D2, b: D2) -> D2 { z2(a, b, |a, b| a + b) }
    pub fn sub2(a: D2, b: D2) -> D2 { z2(a, b, |a, b| a - b) }
    pub fn mul2(a: D2, b: D2) -> D2 { z2(a, b, |a, b| a * b) }
}
pub use imp::{D2, F4};
macro_rules! ops { ($t:ty, $a:ident, $s:ident, $m:ident) => {
    impl Add for $t { type Output = Self; #[inline(always)] fn add(self, o: Self) -> Self { imp::$a(self, o) } }
    impl Sub for $t { type Output = Self; #[inline(always)] fn sub(self, o: Self) -> Self { imp::$s(self, o) } }
    impl Mul for $t { type Output = Self; #[inline(always)] fn mul(self, o: Self) -> Self { imp::$m(self, o) } }
} }
ops!(F4, add4, sub4, mul4);
ops!(D2, add2, sub2, mul2);
