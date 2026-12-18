# CODE_MAP.md — VODKA v0.7.3 Feature-to-File Mapping

**Branch:** `samu/optimizacion-maxima`  
**Purpose:** Map every user-facing feature to its source files and key functions for the optimization fork.

## 1. GPU / VRAM / RAM / CPU Detection

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Detect GPU name, vendor, VRAM | `launcher/src-tauri/src/platform/windows/hardware.rs` | `detect()`, `Hardware` struct |
| All adapters + VRAM GB + RAM GB | `launcher/src-tauri/src/platform/windows/checks.rs` | `facts()`, `Facts` struct |
| NVIDIA driver version parse | `launcher/src-tauri/src/platform/windows/checks.rs` | `nvidia_version(umd: u64) -> (u32, u32)` |
| NVIDIA shader heap profile | `launcher/src-tauri/src/platform/windows/profile.rs` | `nvprofile_probe()`, `ensure_nvprofile()` |
| GPU preference (high perf) | `launcher/src-tauri/src/platform/windows/checks.rs` | `check_gpu_preference()`, `set_gpu_pref_high()` |
| HAGS (hardware-accelerated GPU scheduling) | `launcher/src-tauri/src/platform/windows/checks.rs` | `hw_sch_mode()`, `hags_check()` |
| VRAM placement / shadow promotion | `crates/larp-gpu/src/cardmem/placeline.rs` | `placement_room()`, `mover()` |
| Texture heap allocation (D3D12MA) | `crates/larp-gpu/src/texheap.rs` | `texture()`, `select_block_size()`, `block()`, `bytes()` |

## 2. Upscalers: DLSS, FSR, XeSS, Ray Reconstruction

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| DLSS via NGX (`_nvngx.dll`) | `crates/larp-gpu/src/dlss.rs` | `prepare()`, `ngx()`, `rr_available()`, `rr_at_start()` |
| Ray Reconstruction | `crates/larp-gpu/src/rr.rs` | `gather()`, `ready()`, `status()`, `ask()`, `took()`, `eval_failed()` |
| RR G-buffer conversion | `crates/larp-gpu/src/rr.rs` | `convert::record()`, `Guides`, `Map::parse()` |
| FSR via FidelityFX | `crates/larp-gpu/src/fsr.rs` | `prepare()`, `ready()`, `version()`, `create()`, `dispatch()` |
| XeSS SR via `libxess.dll` | `crates/larp-gpu/src/xess.rs` | `prepare()`, `ready()`, `create()`, `dispatch()`, `preset()` |
| Upscaler selection logic | `crates/larp-gpu/src/dlss.rs` | `wanted()`, `ask_upscaler()`, `ask_scale()`, `answers()`, `on()` |

## 3. Frame Generation: DLSS FG, XeSS FG, MFG-Unlocker, Reflex

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| NVIDIA Streamline (DLSS FG, Reflex, PCL) | `crates/larp-gpu/src/streamline.rs` | `init()`, `active()`, `status()`, `tag()`, `set_constants()`, `reflex_mode()`, `reflex_sleep()` |
| MFG-Unlocker loading | `crates/larp-gpu/src/streamline.rs` | `load_mfg_unlocker()`, `MFG_UNLOCKER_LOADED`, `mfg_unlocker_loaded()` |
| DLSS INT8 (alternative FG) | `crates/larp-gpu/src/streamline.rs` | `load_dlss_int8()`, `dlss_int8_fg()`, `dlss_int8_wanted()` |
| Streamline result OK (incl. VRAM warn=39) | `crates/larp-gpu/src/streamline.rs` | `dlssg_result_ok()`, `RESULT_WARN_OUT_OF_VRAM = 39` |
| XeSS Frame Generation | `crates/larp-gpu/src/xefg.rs` | `swap_chain()`, `tag()`, `on()`, `presents()`, `status()` |
| XeSS FG sleep/metering | `crates/larp-gpu/src/xefg.rs` | `sleep()`, `Meter`, `set_enabled()` |
| DLSS FG inputs (depth, vectors, camera) | `crates/larp-gpu/src/dlssfg/` | `dispatched()`, `take_for_xefg()` |

## 4. Resolution, Series S, Textures, Streaming, Mipmaps

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Render size, DLAA native, Series S guard | `crates/larp-gpu/src/dlss.rs` | `render_size()`, `native_allowed()`, `resolved_scale()` |
| Scaled size (16-tile rounding) | `crates/larp-gpu/src/dlss.rs` | `scaled_size()`, `GRID = 16` |
| Series S preset recommendation (launcher) | `launcher/src/pages/system.ts` | `recommendedPreset()` |
| Mipmaps / texture streaming | `crates/larp-gpu/src/mips.rs` | (117 KB) mip level management, streaming budget |
| Texture heap placement | `crates/larp-gpu/src/texheap.rs` | `texture()`, `allocator()`, `select_block_size()` |
| Mip bias for upscaler | `crates/larp-gpu/src/dlss.rs` | `dlss_mip_scale()`, `mip_bias::set_scale()` |
| Console selection (Series X/S) | `apps/larp/src/main.rs` | `Console::{SeriesX, SeriesS}`, `--console` CLI arg |
| Stream budget / card budget | `apps/larp/src/main.rs` | `--stream-budget`, `--card-budget` CLI args |

## 5. Particles, Smoke, Alpha Blending, Depth, Compute Shaders

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Screen effects strips (DoF, vignette, dark edges, heat haze) | `crates/larp-gpu/src/shader_cache.rs` | `ask_depth_of_field()`, `ask_vignette()`, `ask_dark_edges()`, `ask_heat_haze()`, `postfx_strips()`, `postfx_key()` |
| Enhanced barriers / resource transitions | `crates/larp-gpu/src/barriers.rs` | (145 KB) barrier management |
| Ray tracing shaders | `crates/larp-gpu/src/rt.rs` | (330 KB) DXR shaders |
| Shadows / shadow mapping | `crates/larp-gpu/src/shadow.rs` | (312 KB) shadow casters, pipelines |
| Compute shaders | `crates/larp-gpu/src/` | Multiple compute modules |

## 6. Shader Cache and Graphics Pipelines

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Disk shader cache (VSH5 format) | `crates/larp-gpu/src/shader_cache.rs` | `host_shader()`, `cached_dxil()`, `translation_key()` |
| Pipeline cache (content-addressed) | `crates/larp-pipeline/` | `Cache`, `CacheKey` |
| HLSL → DXIL compilation (build.rs) | `apps/larp/build.rs` | `replacements()`, `compile()`, `dxc()`, `stage_replacements()` |
| Shader cache key (BLAKE3 + build hash) | `crates/larp-gpu/src/shader_cache.rs` | `build()`, `hash_source_normalized()`, `cache_key()` |
| Shader preparation modes | `apps/larp/src/main.rs` | `PrepareShaders`, `--prepare-mode full|balanced|fast` |
| Offline shader prewarming | `crates/larp-gpu/src/shader_cache.rs` | `warm_container()`, `pipeline_host()`, `offline_warp()` |

## 7. FPS Limit, Frame Pacing, VSync, Reflex

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Frame pacing (clock, interval, spin-wait) | `crates/larp-gpu/src/frame.rs` | `set_interval()`, `wait()`, `schedule()`, `sleep_then_spin()`, `SPIN_MARGIN = 1.5ms` |
| Live FPS override (F10) | `crates/larp-gpu/src/frame.rs` | `apply_live_fps()`, `restore_title_fps()`, `configure_fps()` |
| Frame clock / interval | `crates/larp-gpu/src/frame.rs` | `FrameClock`, `Clock`, `effective_interval_us()` |
| VSync / tearing (launcher settings) | `launcher/src-tauri/src/config.rs` | `LaunchOptions.{vsync, allow_tearing}` |
| NVIDIA Reflex (via Streamline) | `crates/larp-gpu/src/streamline.rs` | `reflex_mode()`, `reflex_sleep()`, `marker()` |
| Frame wait statistics | `crates/larp-gpu/src/frame.rs` | `framewaits::Call::{EventWait, EventPoll}` |

## 8. Saved Settings and Launcher Configuration UI

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Launcher config struct | `launcher/src-tauri/src/config.rs` | `Config`, `LaunchOptions`, `Paths`, `Theme` |
| Launch options defaults | `launcher/src-tauri/src/config.rs` | `LaunchOptions::default()` → console=series-s, prepare_mode=full, subrender_workers=8, use_mfg_unlocker=true, vsync=false, async_compute=true |
| Settings definitions | `launcher/src-tauri/src/settings.rs` | `SETTINGS`, `DEFAULT`, setting options, validation |
| Tauri IPC commands | `launcher/src-tauri/src/bindings.rs` | Commands between frontend TypeScript and backend Rust |
| Settings UI | `launcher/src/pages/settings.ts` | All settings screens |
| Play page quick graphics | `launcher/src/pages/play.ts` | `renderQuickGraphicsInner()` → preset, console, resolution, upscaler, frame generation, FPS cap |
| System page / PC checks | `launcher/src/pages/system.ts` | `recommendedPreset()`, `refreshPcChecks()`, `applySetupFix()`, `applyAllSetupFixes()` |
| PC checks (run_checks) | `launcher/src-tauri/src/pcsetup/checks.rs` | `run_checks()` → GPU, driver, preset, pagefile, HAGS, nvprofile, GPU preference, game files, shaders, controllers, overlays, memory/disk |

## 9. Logs, Overlay, Diagnostics

| Feature | File | Key Functions/Types |
|---------|------|---------------------|
| Logging init | `crates/larp-core/src/logging.rs` | `init()` |
| Diagnostic "why" tracking | `crates/larp-gpu/src/askwhy.rs` | `Who`, tracing for why things are skipped |
| Stall diagnostics | `crates/larp-gpu/src/stall.rs` | `start()` |
| Frame capture / GPU crash | `crates/larp-gpu/src/capture.rs` | (70 KB) frame capture, diagnostics |
| NVIDIA Aftermath | `crates/larp-gpu/src/aftermath.rs` | GPU crash details, `LARP_D3D12_DRED=hw` |
| Launcher logs UI | `launcher/src/pages/logs.ts` | Log display |
| Log buffer | `launcher/src/pages/log-buffer.ts` | Circular log line buffer |
| Hitch reporting | `README.md` | `LARP_HITCH_MS`, searches for `hitch: frame interval` |

## 10. Build System and Packaging

| Component | File | Key Details |
|-----------|------|-------------|
| Rust workspace | `Cargo.toml` | members = `["crates/*", "apps/*"]`, license = GPL-3.0-or-later |
| Rust toolchain | `rust-toolchain.toml` | channel = 1.98.1, target = x86_64-pc-windows-msvc |
| Main binary | `apps/larp/Cargo.toml` | bin = `vodka`, version = 0.7.3 |
| Shader compilation build script | `apps/larp/build.rs` | dxc compilation, `-O3`, `-Qstrip_reflect`, SM 6.6 |
| D3D12MA C++ build script | `crates/larp-gpu/build.rs` | cc crate, C++17, `/EHsc` |
| Release packaging script | `scripts/build-release.ps1` | Builds vodka.exe + vodka-launcher.exe, ZIP + NSIS + SHA256SUMS |
| Runtime checks script | `scripts/check.ps1` | `cargo test` + launcher pnpm test/build |
| Runtime downloader | `scripts/get-runtimes.ps1` | Downloads D3D12, DLSS, Streamline, MFG, FSR, SDL3 |
| NSIS installer | `scripts/vodka-setup.nsi` | Windows installer |
| Release flags | `scripts/build-release.ps1` | `-C target-cpu=x86-64-v3`, LTO fat, codegen-units=1, VODKA_BUILD_ID |
| Launcher web UI build | `launcher/package.json` + pnpm | Vue/TypeScript frontend |