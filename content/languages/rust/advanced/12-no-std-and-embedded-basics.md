---
title: "no_std & Embedded Basics"
date: 2026-12-02
description: "Writing Rust without the standard library: core vs alloc vs std, #![no_std] libraries and binaries, panic handlers, embedded-hal drivers you can test on your laptop, and no_std on wasm32."
tags: [rust, advanced, embedded]
lang: rust
topic: advanced
---

# `no_std` & Embedded Basics

The standard library assumes an operating system: a heap, threads, files, a clock. Microcontrollers, bootloaders, kernels and tiny Wasm modules have none of those. `#![no_std]` opts out of `std` and links only `core` (and optionally `alloc`), which still gives you the whole language: traits, generics, iterators, `Option`/`Result`, slices, formatting, atomics.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>#![no_std]</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>#![cfg_attr(not(test), no_std)]</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>extern crate alloc; use alloc::vec::Vec;</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>#[panic_handler] fn panic(info: &amp;core::panic::PanicInfo) -&gt; ! { … }</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>#![no_main]</code> + <code>#[entry] fn main() -&gt; ! { … }</code><span class="syntax-num">(5)</span></div>
</div>

1. **Crate attribute** — link `core` only; the prelude becomes `core::prelude`.
2. **Host-testable library** — `no_std` for real builds, `std` under `cargo test` so the test harness works.
3. **Opt into the heap** — requires a `#[global_allocator]` somewhere in the final binary.
4. **Panic handler** — exactly one per binary, required when nothing links `std`.
5. **No `main` shim** — the runtime crate (e.g. `cortex-m-rt`) provides the reset vector and calls your never-returning entry function.

---

## Explanation

### The three layers

| Crate | Needs | Gives you |
|---|---|---|
| `core` | nothing | primitives, `Option`/`Result`, traits, iterators, slices, `str`, `fmt`, `cell`, `sync::atomic`, `mem`, `ptr`, `num`, `time::Duration` |
| `alloc` | a global allocator | `Box`, `Vec`, `String`, `Rc`, `Arc`, `BTreeMap`, `format!` |
| `std` | an OS | `HashMap` (needs random seed), threads, `Mutex`, `fs`, `net`, `io`, `Instant`, `println!` |

```mermaid
flowchart LR
    core["core"] --> alloc["alloc"] --> std["std"]
    hal["embedded-hal traits"] --> core
    drv["your driver crate"] --> hal
    bsp["HAL for your chip (e.g. stm32, esp, nrf)"] --> hal
    app["firmware binary"] --> drv
    app --> bsp
```

### What a `no_std` binary must provide

| Item | Usually provided by |
|---|---|
| Entry point / reset handler | `cortex-m-rt`, `riscv-rt`, `esp-hal` |
| `#[panic_handler]` | `panic-halt`, `panic-probe` (prints via a debug probe), or your own |
| `#[global_allocator]` (only if using `alloc`) | `embedded-alloc` |
| Linker script / memory map | `memory.x` + the runtime crate |
| Target | `rustup target add thumbv7em-none-eabihf` (Cortex-M4F), `riscv32imc-unknown-none-elf`, … |

### embedded-hal

`embedded-hal` 1.0 defines **traits** (`OutputPin`, `InputPin`, `DelayNs`, `SpiBus`, `I2c`, …) that chip HALs implement. A driver written against the traits (a display, a sensor, a radio) works on every chip, and can be unit-tested on your laptop with mock implementations. Async variants live in `embedded-hal-async`, used with executors such as Embassy.

---

## Examples

### 1. A `no_std` library that still runs `cargo test`

```rust
// src/lib.rs
#![cfg_attr(not(test), no_std)]

/// Fixed-capacity moving average: no heap, usable from an interrupt-free main loop.
pub struct MovingAvg<const N: usize> {
    buf: [i32; N],
    pos: usize,
    len: usize,
    sum: i64,
}

impl<const N: usize> MovingAvg<N> {
    pub const fn new() -> Self { Self { buf: [0; N], pos: 0, len: 0, sum: 0 } }

    pub fn push(&mut self, x: i32) -> i32 {
        if self.len == N { self.sum -= self.buf[self.pos] as i64; } else { self.len += 1; }
        self.buf[self.pos] = x;
        self.sum += x as i64;
        self.pos = (self.pos + 1) % N;
        (self.sum / self.len as i64) as i32
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn averages() {
        let mut m = MovingAvg::<3>::new();
        let out: Vec<i32> = [3, 6, 9, 12].iter().map(|&x| m.push(x)).collect();
        assert_eq!(out, vec![3, 4, 6, 9]);
    }
}
```

```text
running 1 test
test tests::averages ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

Prove it really is `no_std` by building for a target without `std`:

```bash
rustup target add thumbv7em-none-eabihf
cargo build --target thumbv7em-none-eabihf
```

### 2. An optional `std` feature

The common pattern for crates usable on both desktop and MCU:

```toml
[features]
default = ["std"]
std = []
alloc = []
```

```rust
#![cfg_attr(not(feature = "std"), no_std)]

#[cfg(feature = "alloc")]
extern crate alloc;

#[derive(Debug)]
pub enum Error { Overflow, BadChecksum }

impl core::fmt::Display for Error {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        f.write_str(match self { Error::Overflow => "overflow", Error::BadChecksum => "bad checksum" })
    }
}

impl core::error::Error for Error {} // core::error::Error is stable since 1.81

#[cfg(feature = "alloc")]
pub fn decode_all(frames: &[&[u8]]) -> alloc::vec::Vec<u8> {
    frames.iter().flat_map(|f| f.iter().copied()).collect()
}
```

Always write `core::` / `alloc::` paths in the library itself; they work with and without `std`. Embedded users then depend on it with `default-features = false`.

### 3. A minimal bare-metal binary (Cortex-M)

```toml
# .cargo/config.toml
[build]
target = "thumbv7em-none-eabihf"

[target.thumbv7em-none-eabihf]
rustflags = ["-C", "link-arg=-Tlink.x"]   # link.x comes from cortex-m-rt and includes memory.x
```

```rust
// src/main.rs
#![no_std]
#![no_main]

use core::sync::atomic::{AtomicU32, Ordering};
use cortex_m_rt::entry;

static TICKS: AtomicU32 = AtomicU32::new(0);

#[entry]
fn main() -> ! {
    loop {
        TICKS.fetch_add(1, Ordering::Relaxed);
        cortex_m::asm::wfi(); // sleep until the next interrupt
    }
}

#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    // In real firmware: log via a probe (defmt + panic-probe), then reset
    loop {
        cortex_m::asm::bkpt();
    }
}
```

`main` returns `!` because there is nothing to return to. Global mutable state uses atomics or `critical-section` mutexes instead of `static mut` (see [Atomics](./11-atomics-and-memory-ordering)).

### 4. A portable embedded-hal driver, tested on the host

```rust
// driver crate src/lib.rs, depends on embedded-hal = "1"
#![cfg_attr(not(test), no_std)] // std in tests: the mocks use Vec and println!
use embedded_hal::delay::DelayNs;
use embedded_hal::digital::OutputPin;

pub fn blink<P: OutputPin, D: DelayNs>(led: &mut P, delay: &mut D, times: u32) -> Result<(), P::Error> {
    for _ in 0..times {
        led.set_high()?;
        delay.delay_ms(100);
        led.set_low()?;
        delay.delay_ms(100);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::convert::Infallible;
    use embedded_hal::digital::ErrorType;

    struct MockPin(Vec<bool>);
    impl ErrorType for MockPin { type Error = Infallible; }
    impl OutputPin for MockPin {
        fn set_high(&mut self) -> Result<(), Infallible> { self.0.push(true); Ok(()) }
        fn set_low(&mut self) -> Result<(), Infallible> { self.0.push(false); Ok(()) }
    }

    struct CountingDelay(u32);
    impl DelayNs for CountingDelay {
        fn delay_ns(&mut self, ns: u32) { self.0 += ns / 1_000_000; }
    }

    #[test]
    fn blinks_twice() {
        let (mut pin, mut delay) = (MockPin(vec![]), CountingDelay(0));
        blink(&mut pin, &mut delay, 2).unwrap();
        println!("{:?} {}ms", pin.0, delay.0);
        assert_eq!(pin.0, [true, false, true, false]);
    }
}
```

```text
[true, false, true, false] 400ms
```

(Shown with `cargo test -- --nocapture`.) On hardware the same `blink` takes your chip HAL's GPIO pin and delay types. The `embedded-hal-mock` crate provides ready-made mocks with expectation checking.

### 5. `no_std` on wasm32

`wasm32-unknown-unknown` *has* a `std`, but much of it (threads, files, clock) is stubbed out and panics or errors at runtime. For the smallest possible module, go `no_std`:

```rust
#![no_std]

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable() // traps; no formatting machinery linked in
}

#[unsafe(no_mangle)]
pub extern "C" fn checksum(ptr: *const u8, len: usize) -> u32 {
    // SAFETY: the host passes a valid region of linear memory
    let bytes = unsafe { core::slice::from_raw_parts(ptr, len) };
    bytes.iter().fold(0u32, |acc, &b| acc.rotate_left(5) ^ b as u32)
}
```

```bash
cargo build --release --target wasm32-unknown-unknown   # crate-type = ["cdylib"]
```

A module like this is a few hundred bytes (about 500 bytes with Rust 1.96). Add `alloc` with a small allocator only if you need it. For JS-facing modules, `wasm-bindgen` needs `std` (or its `alloc` support); see [wasm-bindgen core concepts](/languages/rust/wasm-bindgen/00-core-concepts) and the [FlowLens web embedding](/projects/flowlens-chart/05-web-embedding-and-wasm-bridge).

---

## Pitfalls

- **A dependency pulls in `std`.** One crate with default features enabled breaks the build with "can't find crate for `std`". Use `default-features = false` and check with `cargo tree -e features`.
- **`HashMap` isn't in `alloc`.** It needs a random seed source; use `BTreeMap`, `heapless::FnvIndexMap`, or `hashbrown` with a fixed hasher.
- **Formatting bloat.** `core::fmt` with `{:?}` on floats can add 10+ KB of flash. Use `defmt` for logging on MCUs; keep panic messages out of tiny Wasm builds.
- **Two panic handlers** (your own plus `panic-halt`) give "found duplicate lang item `panic_impl`". Pick one.
- **Forgetting `-> !`.** Embedded entry points and panic handlers must never return; the compiler enforces the type.

---

## See also

- [Atomics & Memory Ordering](./11-atomics-and-memory-ordering) — shared state with interrupts
- [Unsafe Rust](./05-unsafe-rust) and [FFI & C Interop](./06-ffi-and-c-interop) — talking to vendor C SDKs
- [Memory Layout & repr](./08-memory-layout-and-repr) — register blocks with `repr(C)`
- [C++ embedded audio on ESP32](/languages/cpp/embedded/) and the [XIAO nRF52840 voice KWS project](/projects/xiao-voice-kws/) (a Cortex-M4F, the same `thumbv7em-none-eabihf` class of chip used above) — the same constraints from the C/C++ side

---

Next: [Back to the Advanced Rust index](./index)
