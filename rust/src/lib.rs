//! Rechenkerne von Sidera als WebAssembly-Bibliothek.
//!
//! Die JavaScript-Fassungen in `src/*.js` bleiben Referenz und Rückfall. Alles außer dem neuronalen Netz (`nn`) und
//! TGV (`tgv`) rechnet in derselben Reihenfolge und Genauigkeit wie dort (f64-Zwischenwerte, f32-Speicher) und liefert
//! bitgleiche Ergebnisse; `nn` und `tgv` rechnen mit f32 und vier Werten gleichzeitig (Abweichung siehe test/rust_test.js).
//!
//! Aufruf nur über die Brücke `src/11_rust.js`: Sie reserviert mit `rs_alloc`, kopiert die Daten hinein und prüft vorher
//! alle Längen. Zeiger sind daher gültig, ausgerichtet (16 Byte) und überlappen sich nicht. Ein Verstoß gegen Grenzen
//! innerhalb der Kerne endet als Trap, den die Brücke abfängt – danach rechnet JavaScript.

mod fft;
mod filters;
mod morph;
mod nn;
mod planet;
mod poisson;
mod simd;
mod stack;
mod tgv;
mod warp;

use std::alloc::{alloc, dealloc, Layout};

/// Speicher für die Brücke, 16-Byte-Ausrichtung; 0 = nicht genug Speicher.
#[no_mangle]
pub extern "C" fn rs_alloc(bytes: usize) -> *mut u8 {
    match Layout::from_size_align(bytes.max(16), 16) {
        Ok(l) => unsafe { alloc(l) },
        Err(_) => std::ptr::null_mut(),
    }
}

/// # Safety
/// `p` stammt von `rs_alloc(bytes)` und wird danach nicht mehr benutzt.
#[no_mangle]
pub unsafe extern "C" fn rs_free(p: *mut u8, bytes: usize) {
    if !p.is_null() {
        if let Ok(l) = Layout::from_size_align(bytes.max(16), 16) {
            dealloc(p, l);
        }
    }
}

/// Schnittstellen-Version: Die Brücke lehnt eine unpassende Binärdatei ab.
#[no_mangle]
pub extern "C" fn rs_abi() -> u32 {
    1
}

/// Zeiger der Brücke als Slice.
/// # Safety
/// siehe Modulbeschreibung (gültiger Bereich von `n` Elementen, ausgerichtet, keine Überlappung)
#[inline(always)]
pub(crate) unsafe fn sl<'a, T>(p: *const T, n: usize) -> &'a [T] {
    std::slice::from_raw_parts(p, n)
}
/// # Safety
/// wie `sl`, zusätzlich exklusiv
#[inline(always)]
pub(crate) unsafe fn slm<'a, T>(p: *mut T, n: usize) -> &'a mut [T] {
    std::slice::from_raw_parts_mut(p, n)
}

/// Spiegelindex wie `mirrorIdx` in 10_core.js
#[inline]
pub(crate) fn mirror(mut i: isize, n: usize) -> usize {
    if n <= 1 {
        return 0;
    }
    let n = n as isize;
    while i < 0 || i >= n {
        if i < 0 {
            i = -i;
        }
        if i >= n {
            i = 2 * n - 2 - i;
        }
    }
    i as usize
}
