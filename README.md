# VODKA x MONSTER — Build Optimizada RTX 3050 4 GB

[![Versión](https://img.shields.io/badge/versi%C3%B3n-v0.7.3-blue.svg)](./VODKA-MONSTER/CHANGELOG.md)
[![Licencia](https://img.shields.io/badge/licencia-GPL--3.0-green.svg)](./VODKA-MONSTER/LICENSE)
[![Build](https://img.shields.io/badge/build-655fe6609b7c-20261217231207-orange.svg)](./dist/)

**VODKA x MONSTER** es una build optimizada de **VODKA v0.7.3** (fork de `larp`, capa de compatibilidad Xbox Series → Windows D3D12) preparada específicamente para hardware con **VRAM limitada**, en particular **RTX 3050 Laptop 4 GB**.

> ⚠️ **Importante:** Esta carpeta **no contiene archivos del juego** (GTA 6 u otro título Xbox Series). Debes proveer tu propia copia del juego. El repositorio solo incluye la capa de compatibilidad, el launcher, shaders de reemplazo y documentación.

---

## 🔌 Portabilidad y configuración automática por hardware

Esta build es **portátil y autoconfigurante**: el launcher (`vodka-launcher.exe`) verifica el dispositivo en el que se ejecuta y ajusta automáticamente los parámetros gráficos según la **VRAM detectada**, sin necesidad de editar archivos ni tocar configuraciones avanzadas.

| VRAM detectada | Perfil aplicado | Resolución | Upscaler | Frame Generation | Ray Tracing | Límite FPS |
|----------------|-----------------|------------|----------|------------------|-------------|------------|
| **≤ 4 GB** | 4 GB (seguro) | 1280×720 | FSR / DLSS Rendimiento | OFF | OFF | 30 |
| **≤ 6 GB** | 6 GB | 1920×1080 | DLSS Calidad | OFF | ON | 60 |
| **≤ 8 GB** | 8 GB | 1920×1080 | DLSS Calidad | 2× | ON | 60 |
| **≤ 12 GB** | 12 GB+ | 2560×1440 | DLSS Calidad | 2× | ON | 60 |
| **Desconocida** | 4 GB (conservador) | 1280×720 | FSR / DLSS Rendimiento | OFF | OFF | 30 |

El perfil se puede cambiar en cualquier momento desde **Settings → Graphics → VRAM profile** (auto / 4 GB / 6 GB / 8 GB / 12 GB+ / custom). También está disponible el botón **Restore safe values**, que forza Frame Generation y Ray Reconstruction a **OFF** cuando la VRAM es de 4 GB o menos, protegiendo la estabilidad en tarjetas con memoria limitada.

> 💡 **Nota:** Los archivos de configuración (`settings.ini` y `launch-rtx3050-4gb.ps1`) ya vienen precargados con el perfil RTX 3050 4 GB, pero el launcher los sobrescribirá con el perfil óptimo detectado para tu hardware al iniciar.

---

## 🚀 Mejoras aplicadas en esta build

### 🎨 Branding VODKA x MONSTER
- **Título de la ventana:** `VODKA x MONSTER`
- **Nombre del producto:** `VODKA x MONSTER`
- **Tema por defecto:** *Monster* (dark venom green / neón `#00ff41`)
  - Fondo oscuro verde profundo
  - Acentos en verde neón brillante
  - Texto en verde claro para máxima legibilidad

### ⚡ Optimizaciones para RTX 3050 4 GB (P-01 a P-06)

| Parche | Archivo | Cambio | Estado |
|--------|---------|--------|--------|
| **P-01** | `dlss-int8\dlssg_sm86.ini` | `Enabled=0` — Frame Generation desactivado | ✅ Aplicado |
| **P-02** | `launch-rtx3050-4gb.ps1` | Resolución `1280x720` + DLSS Performance | ✅ Aplicado |
| **P-03** | `launch-rtx3050-4gb.ps1` | Ray Tracing desactivado (`LARP_RAY_TRACING='0'`) | ✅ Aplicado |
| **P-04** | `launch-rtx3050-4gb.ps1` | Límite de FPS a `30` estable | ✅ Aplicado |
| **P-05** | `launch-rtx3050-4gb.ps1` | Variables de entorno VRAM (`HOST_RAM_FLOOR_MB=768`, `ADAPTIVE_MIP_LIMITS=1`) | ✅ Aplicado |
| **P-06** | `launch-rtx3050-4gb.ps1` | Pipelines: `LAZY_PIPELINES=0`, `KEEP_GRAPHICS_PIPELINES=base` | ✅ Aplicado |

Además se agregó un **`settings.ini`** consolidado con todos los valores del perfil RTX 3050 4 GB (presupuesto VRAM 3600 MB, reducción automática, etc.).

### 📦 Contenido de la build

| Artifact | Descripción |
|----------|-------------|
| `dist/vodka-win64.zip` | Versión portable — extraer y ejecutar |
| `dist/VODKA-Setup.exe` | Instalador Windows (NSIS) |
| `dist/SHA256SUMS.txt` | Checksums SHA-256 para verificar integridad |
| `vodka.exe` | Runtime principal (fat LTO, x86-64-v3) |
| `vodka-launcher.exe` | Launcher Tauri con GUI |
| `shader-replace/` | 182 shaders HLSL→DXIL compilados |

---

## 📂 Estructura de carpetas

```
vodka-monster-main/
├── README.md                      ← Este archivo (resumen de mejoras)
├── VODKA-MONSTER/                 ← Distribución de binarios (release)
│   ├── vodka.exe                  ← Runtime principal
│   ├── vodka-launcher.exe         ← Launcher GUI (Tauri)
│   ├── settings.ini               ← Config consolidada RTX 3050 4 GB
│   ├── launch-rtx3050-4gb.ps1     ← Script de lanzamiento con variables de entorno
│   ├── dlss-int8\dlssg_sm86.ini   ← DLSS INT8 (FG desactivado)
│   ├── PATCH_PLAN.md              ← Plan de parches aplicados
│   ├── TEST_LOG.md                ← Registro de mediciones antes/después
│   ├── LISTA_ARCHIVOS_MODIFICADOS.md ← Trazabilidad de cambios (SHA-256)
│   ├── ROLLBACK.md                ← Sistema de rollback por hash
│   ├── AUDIT.md                   ← Auditoría sin modificación de código
│   ├── RTX3050-4GB.md             ← Perfil de configuración seguro
│   ├── DIAGNOSTIC.md              ← Diagnóstico de partículas y frame pacing
│   ├── CHANGELOG.md               │
│   ├── README.md                  │  Documentación original de VODKA
│   ├── LICENSE                    │
│   ├── shader-replace/            │  Shaders de reemplazo (182 archivos)
│   ├── dlss\                      │  DLSS NGX + Ray Reconstruction
│   ├── streamline\                │  NVIDIA Streamline (FG + Reflex)
│   ├── mfg\                       │  MFG-Unlocker v1.7.3
│   ├── fsr\                       │  FidelityFX FSR
│   ├── xess\                      │  Intel XeSS
│   ├── D3D12\                     │  Direct3D 12 Agility SDK 1.620.2
│   └── scripts\get-runtimes.ps1   │  Descargador de runtimes verificado
│
└── vodka-monster-main/            ← Código fuente compilable (Rust + Tauri)
    ├── Cargo.toml                 ← Workspace Rust
    ├── apps/larp/                 ← vodka.exe (CLI front-end)
    ├── launcher/                  ← vodka-launcher.exe (Tauri + Vue)
    ├── crates/                    ← 14 crates de biblioteca Rust
    ├── shaders/                   ← Fuentes HLSL de reemplazo
    ├── linux\                     ← Scripts de lanzamiento Linux
    ├── scripts\build-release.ps1  ← Script de compilación y empaquetado
    └── rust-toolchain.toml        ← Rust 1.98.1
```

---

## 🎮 Cómo usar la build

### Opción A: Portable (ZIP)
1. Descarga `vodka-win64.zip` y `SHA256SUMS.txt` de la carpeta `dist/`.
2. Verifica el hash: `Get-FileHash -Algorithm SHA256 .\vodka-win64.zip`.
3. Extrae el ZIP a una carpeta de escritura **fuera** de tu directorio del juego.
4. Ejecuta `launch-rtx3050-4gb.ps1` (edita `<RUTA_AL_JUEGO>` con la ruta a tu copia de Xbox Series).
5. O ejecuta directamente: `.\vodka.exe run '<RUTA_AL_JUEGO>\game_scarlett_master.exe' --execute --console series-s`

### Opción B: Instalador Windows
1. Ejecuta `VODKA-Setup.exe` (verifica hash con `SHA256SUMS.txt` primero).
2. Sigue el asistente de instalación.
3. Usa el acceso directo o ejecuta `vodka-launcher.exe`.

---

## ⚙️ Configuración recomendada (RTX 3050 4 GB)

Ya aplicada por defecto en `settings.ini` y `launch-rtx3050-4gb.ps1`:

| Ajuste | Valor | Motivo |
|--------|-------|--------|
| Resolución | 1280×720 | Reduce carga GPU y VRAM |
| Upscaler | DLSS Rendimiento | Mejor relación FPS/calidad en 4 GB |
| Frame Generation | **OFF** | Elimina toggleo y artefactos de partículas |
| Ray Tracing | **OFF** | Libera VRAM en tarjetas de 4 GB |
| Límite FPS | 30 FPS | Estable y realista para RTX 3050 |
| Perfil consola | Series S | Menos draws, menos VRAM |
| Presupuesto VRAM | 3600 MB | Margen de seguridad de 400 MB |

---

## 📊 Documentación de trazabilidad

Todos los cambios están documentados con **SHA-256 antes/después** para permitir rollback sin Git:

- `PATCH_PLAN.md` — Plan de parches con hipótesis, prueba, resultado y rollback
- `LISTA_ARCHIVOS_MODIFICADOS.md` — Registro de archivos modificados e hashes
- `TEST_LOG.md` — Plantilla de medición repetible de 5 minutos
- `ROLLBACK.md` — Sistema de rollback por hash de archivo

---

## 🛠️ Construir desde código fuente

Si quieres recompilar el código fuente en `vodka-monster-main/`:

**Requisitos:**
- Rust 1.98.1 (via rustup, `rust-toolchain.toml`)
- Visual Studio Build Tools (C++ x64 + Windows SDK)
- DirectX Shader Compiler (DXC) — variable `DXC`
- Node.js 24 + pnpm 11 (launcher Tauri)
- NSIS (para el instalador Windows)

**Comandos:**
```powershell
# Runtime + launcher
.\scripts\check.ps1

# Build de release completo (ZIP + instalador)
.\scripts\build-release.ps1
```

---

## 📄 Licencia

VODKA está bajo **GPL-3.0-or-later**. Consulta `VODKA-MONSTER/LICENSE` y el `LICENSE` del código fuente.

Cada release binaria debe incluir acceso al código fuente correspondiente (incluyendo scripts de build, shaders y fuentes del launcher) según GPLv3 sección 6.

---

## 🤝 Comunidad y soporte

- **Chat y ayuda:** [VODKA en Fluxer](https://fluxer.gg/KWtkSeP9)
- **Apoyar el desarrollo:** [Ko-fi de skuza](https://ko-fi.com/skuza)
- **Mirror del código:** [git.gtahub.st/skuza/vodka](https://git.gtahub.st/skuza/vodka)

---

*Build generada el 17/12/2026 — Commit `655fe6609b7c` — Build ID `655fe6609b7c-20261217231207`*
