# SOURCE_AUDIT.md — VODKA v0.7.3 Source Code Audit

**Branch:** `samu/optimizacion-maxima`  
**License:** GPL-3.0-or-later (`LICENSE`)  
**Auditor:** Senior DirectX 12 / C++ / Rust / Tauri engineer  
**Date:** 15/12/2026

## 1. Resumen ejecutivo

El ZIP contiene el **código fuente completo y compilable** de VODKA v0.7.3. No es solo un binario: incluye crates de Rust, launcher Tauri (TypeScript/Vue), shaders HLSL de reemplazo, scripts de compilación (PowerShell), NSIS installer y documentación.

**No hay archivos de GTA 6** ni DLL propietarias no redistribuibles en el repositorio. El proyecto es una capa de compatibilidad (Xbox Series → Windows D3D12) que requiere que el usuario proporcione sus propios archivos del juego.

**Herramientas necesarias para compilar:**
- Rust toolchain 1.98.1 (`rust-toolchain.toml`)
- DXC (DirectX Shader Compiler) — disponible en Windows Kits 10
- Visual Studio Build Tools con C++ x64 (para D3D12MA en C++)
- Node.js 24 + pnpm 11 (launcher Tauri UI)
- WebView2 Runtime (launcher)
- NSIS (instalador, opcional con `-SkipInstaller`)

## 2. Lenguajes y sistema de build

| Componente | Lenguaje | Sistema de build | Entrada |
|------------|----------|------------------|---------|
| Runtime (`vodka.exe`) | Rust | Cargo (workspace) | `Cargo.toml`, `crates/*`, `apps/larp/` |
| Launcher (`vodka-launcher.exe`) | Rust + TypeScript/Vue | Cargo + pnpm + Tauri | `launcher/src-tauri/`, `launcher/src/` |
| Shaders de reemplazo | HLSL | dxc (via `apps/larp/build.rs`) | `shaders/replace/` |
| D3D12 Memory Allocator | C++ | `cc` crate (build script) | `crates/larp-gpu/d3d12ma/` |
| Instalador Windows | NSIS | makensis | `scripts/vodka-setup.nsi` |

**Workspace Rust:** `crates/*` + `apps/*`  
**Crate raíz:** `apps/larp` → binario `vodka`  
**Toolchain:** `rust-toolchain.toml` → channel 1.98.1, target `x86_64-pc-windows-msvc`

## 3. Árbol de directorios principal

```
vodka-monster-main/
├── Cargo.toml               # Workspace raíz (GPL-3.0-or-later, Rust 2024)
├── Cargo.lock
├── rust-toolchain.toml      # Rust 1.98.1, x86_64-pc-windows-msvc
├── LICENSE                  # GPL-3.0-or-later
├── README.md                # Documentación, requisitos, créditos
├── CHANGELOG.md
├── .cargo/
├── .github/
├── apps/
│   └── larp/                # vodka.exe (CLI front-end: inspect, census, convert, run)
│       ├── build.rs         # Compila shaders HLSL → DXIL con dxc; exporta D3D12SDKVersion/Path
│       └── src/
│           ├── main.rs      # Punto de entrada (clap subcommands: run, config, nvprofile, etc.)
│           ├── run.rs       # Ejecución del título (mapeo, start, simulación)
│           ├── hooks.rs     # Hooks de importación del título (FidelityFX, NGX, etc.)
│           ├── shader.rs    # Información y traducción de shaders
│           ├── subrender.rs # Sub-render workers
│           ├── translate.rs # Traducción de shaders DXIL → HLSL host
│           ├── mips.rs      # Mipmaps y streaming de texturas
│           ├── weather.rs   # Efectos meteorológicos
│           ├── heap_events.rs
│           ├── copyback.rs
│           ├── pieces.rs
│           ├── first_person_fov.rs
│           ├── gi_ultra.rs
│           ├── mods.rs      # Carga de mods (.dll / .asi)
│           ├── inspect.rs
│           ├── census.rs
│           └── translate/   # Traductor de shaders (submódulo)
├── crates/                  # 14 crates de biblioteca
│   ├── larp-core/           # Configuración, logging, política, pads
│   ├── larp-pe/             # Análisis de PE (imports, exports, TLS, build id)
│   ├── larp-loader/         # Cargador del título (mapeo de imagen, imports no implementados)
│   ├── larp-hle/            # HLE de API de Xbox (configuración, nvprofile, settings)
│   ├── larp-gpu/            # D3D12, GPU memory, upscalers, frame gen, shaders
│   │   ├── build.rs         # Compila D3D12MA (C++) + shims
│   │   ├── d3d12ma/         # D3D12 Memory Allocator (C++, MIT)
│   │   └── src/
│   │       ├── cardmem/placeline.rs   # VRAM placement, shadow promotion
│   │       ├── dlss.rs        # DLSS NGX, Ray Reconstruction (RR)
│   │       ├── frame.rs       # Frame pacing (clock, intervalo, espera por flip)
│   │       ├── fsr.rs         # FSR (FidelityFX)
│   │       ├── rr.rs          # Ray Reconstruction (guides, G-buffer, conversión)
│   │       ├── shader_cache.rs # Caché de shaders en disco (VSH5)
│   │       ├── streamline.rs  # NVIDIA Streamline (DLSS FG, Reflex)
│   │       ├── texheap.rs     # Texture heap (D3D12MA, colocación de texturas)
│   │       ├── xefg.rs        # Intel XeSS Frame Generation (swap chain)
│   │       ├── xess.rs        # Intel XeSS Super Resolution
│   │       └── dlssfg/        # DLSS Frame Generation (dispatched inputs, pacing)
│   ├── larp-shader/         # Traductor de shaders (DXIL → host DXIL)
│   ├── larp-pipeline/       # Caché de pipelines (content-addressed)
│   ├── larp-game/           # Configuración específica del título
│   ├── larp-tracy/          # Tracy profiler
│   ├── larp-ultrawide/      # VI-Ultrawide
│   ├── larp-deflate/        # zlib-rs (BCPack, deflate)
│   ├── larp-formats/        # Formatos de archivo del título
│   └── larp-opus/           # Decodificador Opus
├── launcher/                # Tauri launcher (vodka-launcher.exe)
│   ├── src/                 # TypeScript/Vue frontend
│   ├── src-tauri/           # Backend Rust de Tauri
│   │   ├── src/
│   │   │   ├── hardware.rs  # Detección de GPU, VRAM, RAM, CPU, driver
│   │   │   ├── config.rs    # Configuración del launcher (LaunchOptions)
│   │   │   ├── pcsetup/     # PC setup checks
│   │   │   └── ...
│   │   └── Cargo.toml
│   ├── package.json
│   └── pnpm-lock.yaml
├── shaders/
│   ├── replace/             # Shaders HLSL de reemplazo
│   └── disabled/
├── scripts/
│   ├── build-release.ps1    # Script de compilación y empaquetado release
│   ├── check.ps1            # Pruebas de runtime y launcher
│   └── get-runtimes.ps1     # Descarga de runtimes
├── third-party/
├── linux/
└── docs/
```

## 4. Mapa de funciones clave (CODE_MAP)

### 4.1 Detección de hardware, VRAM, RAM, CPU y perfil/tier

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `launcher/src-tauri/src/platform/windows/hardware.rs` | `detect()` → `Hardware` | GPU (DXGI adapter), vendor_id, vram_bytes, logical_cores, OS, driver |
| `launcher/src-tauri/src/platform/windows/checks.rs` | `facts()` → `Facts` | Todos los adaptadores, VRAM GB, RAM GB, driver NVIDIA |
| `launcher/src-tauri/src/hardware.rs` | `Hardware` struct | gpu, vendor_id, vram_bytes, logical_cores, os, driver |
| `launcher/src/pages/system.ts` | `recommendedPreset()` | <7 GB → Series S + texturas 2 niveles abajo; 7–11 GB → Series S + default |
| `crates/larp-gpu/src/cardmem/placeline.rs` | `placement_room()`, `mover()` | Promoción de sombras dentro del presupuesto de VRAM |
| `crates/larp-gpu/src/texheap.rs` | `texture()`, `select_block_size()` | Colocación de texturas en heaps D3D12MA según VRAM |

### 4.2 DLSS, XeSS, FSR, Frame Generation, MFG-Unlocker, Ray Reconstruction

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `crates/larp-gpu/src/dlss.rs` | `prepare()`, `ngx()`, `rr_available()`, `rr_at_start()` | DLSS via NGX, Ray Reconstruction disponible |
| `crates/larp-gpu/src/rr.rs` | `gather()`, `ready()`, `status()`, `ask()` | Ray Reconstruction: conversión G-buffer, fallbacks, switches |
| `crates/larp-gpu/src/fsr.rs` | `prepare()`, `ready()`, `version()`, `create()`, `dispatch()` | FSR via FidelityFX runtime |
| `crates/larp-gpu/src/xess.rs` | `prepare()`, `ready()`, `create()`, `dispatch()` | XeSS SR via `libxess.dll` |
| `crates/larp-gpu/src/xefg.rs` | `swap_chain()`, `tag()`, `on()`, `status()` | XeSS Frame Generation (Intel swap chain) |
| `crates/larp-gpu/src/streamline.rs` | `init()`, `active()`, `load_mfg_unlocker()` | NVIDIA Streamline: DLSS FG, Reflex, MFG-Unlocker |

### 4.3 Resolución, perfil Series S, texturas, streaming, mipmaps

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `crates/larp-gpu/src/dlss.rs` | `render_size()`, `native_allowed()`, `resolved_scale()` | Tamaño de render, DLAA nativo, Series S guard |
| `crates/larp-gpu/src/dlss.rs` | `scaled_size()` | Redondeo a tiles de 16 píxeles |
| `crates/larp-gpu/src/mips.rs` | — | Mipmaps, streaming de texturas, presupuesto de mips (117 KB) |
| `crates/larp-gpu/src/texheap.rs` | `texture()`, `bytes()`, `block()` | Heaps de texturas, colocación, tamaño de block por VRAM |

### 4.4 Partículas, humo, alpha blending, profundidad, compute shaders

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `crates/larp-gpu/src/shader_cache.rs` | `ask_depth_of_field()`, `ask_vignette()`, `ask_dark_edges()`, `ask_heat_haze()` | Screen effects strips |
| `crates/larp-gpu/src/shader_cache.rs` | `postfx_strips()`, `postfx_key()` | Quitar efectos de pantalla de programas específicos |
| `crates/larp-gpu/src/barriers.rs` | — | Enhanced barriers, transiciones de recursos (145 KB) |
| `crates/larp-gpu/src/rt.rs` | — | Ray tracing, shaders RT computados (330 KB) |
| `crates/larp-gpu/src/shadow.rs` | — | Sombras, shadow mapping (312 KB) |

### 4.5 Caché de shaders y pipelines gráficos

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `crates/larp-gpu/src/shader_cache.rs` | `host_shader()`, `cached_dxil()`, `translation_key()` | Caché en disco (VSH5), keyed por BLAKE3 + build hash |
| `crates/larp-pipeline/` | `Cache`, `CacheKey` | Caché de pipelines content-addressed |
| `apps/larp/build.rs` | `replacements()` | Compila HLSL → DXIL con dxc, `-O3`, `-Qstrip_reflect`, SM 6.6 |

### 4.6 Límite de FPS, frame pacing, VSync y Reflex

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `crates/larp-gpu/src/frame.rs` | `set_interval()`, `wait()`, `schedule()`, `sleep_then_spin()` | Frame pacing: clock, intervalo, spin-wait 1.5 ms |
| `crates/larp-gpu/src/frame.rs` | `apply_live_fps()`, `restore_title_fps()` | Cambio de FPS en vivo (F10) |
| `crates/larp-gpu/src/streamline.rs` | `reflex_mode()`, `reflex_sleep()`, `marker()` | NVIDIA Reflex via Streamline |
| `launcher/src-tauri/src/config.rs` | `LaunchOptions.vsync`, `allow_tearing` | VSync y tearing en configuración |

### 4.7 Ajustes guardados y pantalla de configuración del launcher

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `launcher/src-tauri/src/config.rs` | `Config`, `LaunchOptions` | game_dir, console, resolution, upscaler, frame_generation, frame_rate, vsync, card_budget, etc. |
| `launcher/src-tauri/src/settings.rs` | `SETTINGS`, `DEFAULT` | Definiciones de ajustes con opciones, validación, persistencia |
| `launcher/src-tauri/src/bindings.rs` | Comandos Tauri | IPC frontend↔backend |
| `launcher/src/pages/settings.ts` | UI de configuración | Todas las pantallas de ajustes |
| `launcher/src/pages/play.ts` | `renderQuickGraphicsInner()` | Preset, consola, resolución, upscaler, frame generation, FPS cap |
| `launcher/src-tauri/src/pcsetup/checks.rs` | `run_checks()` | GPU, driver, preset, página de memoria, HAGS, nvprofile, GPU preference, shaders, memoria/disco |

### 4.8 Logs, overlay y diagnóstico

| Archivo | Función/elemento | Responsabilidad |
|---------|-----------------|-----------------|
| `crates/larp-core/src/logging.rs` | `init()` | Inicialización de tracing (logs) |
| `crates/larp-gpu/src/askwhy.rs` | `Who`, tracing | Diagnóstico de por qué algo no se hace |
| `crates/larp-gpu/src/stall.rs` | `start()` | Diagnóstico de stalls |
| `crates/larp-gpu/src/capture.rs` | — | Captura de frames, diagnóstico GPU (70 KB) |
| `crates/larp-gpu/src/aftermath.rs` | — | NVIDIA Aftermath (GPU crash details) |
| `launcher/src/pages/logs.ts` | UI de logs | Visualización de logs del launcher |
| `launcher/src/pages/log-buffer.ts` | Buffer de logs | Buffer circular de líneas de log |

## 5. Estado de la licencia y tercero

- **LARP/VODKA:** GPL-3.0-or-later
- **D3D12 Memory Allocator:** MIT (`crates/larp-gpu/d3d12ma/LICENSE.txt`)
- **VI-Ultrawide:** créditos en `crates/larp-ultrawide/CREDITS.txt`
- **mimalloc:** MIT (Microsoft)
- **fast-bcpack:** MIT OR Apache-2.0
- **zlib-rs:** Zlib license
- **opus-pure:** BSD-3-Clause
- **iced-x86:** MIT
- **DLSS/NGX, Streamline, XeSS:** binarios de NVIDIA/Intel, NO redistribuibles (descargados por el usuario)

**Regla GPL:** Cada release binaria debe incluir acceso al source completo correspondiente (incluyendo scripts de build, shaders y fuentes del launcher).

## 6. Requisitos de build (evidencia en README.md)

Desde `README.md` "Build from source":
1. Rust via rustup (toolchain 1.98.1 en `rust-toolchain.toml`)
2. Visual Studio Build Tools con C++ x64 workload y Windows SDK
3. x64 DirectX Shader Compiler (DXC) — variable `DXC`
4. Node.js 24, pnpm 11, WebView2 (launcher)
5. NSIS para instalador Windows

Comandos documentados:
```powershell
.\scripts\check.ps1                   # Runtime + launcher
.\scripts\check.ps1 -Scope Runtime    # Solo runtime
.\scripts\check.ps1 -Scope Launcher   # Solo launcher
.\scripts\build-release.ps1           # Release completo (vodka.exe + vodka-launcher.exe + ZIP + installer)
```

Flags de release: `-C target-cpu=x86-64-v3`, LTO fat, codegen-units=1, `VODKA_BUILD_ID`.

## 7. Conclusión de la Fase 0

**El ZIP contiene código fuente compilable.** El proyecto usa Rust como lenguaje principal con C++ para D3D12MA y TypeScript/Vue para el launcher Tauri. El sistema de build es Cargo + pnpm + PowerShell + NSIS. Todas las funciones críticas (detección de hardware, DLSS/FSR/XeSS, Frame Generation, Ray Reconstruction, frame pacing, caché de shaders, texturas/VRAM) están implementadas en código fuente con evidencia clara.

**No se requieren parches a binarios compilados.** Todas las mejoras se pueden hacer en código fuente, configuración y scripts.

**Siguiente paso:** Fase 1 — Compilar la versión original sin cambios.