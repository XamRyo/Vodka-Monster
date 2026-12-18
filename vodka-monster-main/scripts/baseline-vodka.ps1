<#
.SYNOPSIS
    Baseline de VODKA-MONSTER para RTX 3050 4 GB desde vodka-launcher.exe (botón Play).
    Dos pasadas con la misma data/cache: calentamiento (no medido) + baseline medida (5 min).
    Solo usa variables de entorno y argumentos que existen en el código fuente del fork.
    No modifica ni toca archivos del juego. No instala nada.

.DESCRIPTION
    Flujo:
      1. Abre vodka-launcher.exe.
      2. Pasada 1 (calentamiento, no medida): haces clic en Play, juegas ~2 min,
         cierras el juego. Se llenan shaders y caché.
      3. Pasada 2 (baseline medida, 5 min): haces clic en Play de nuevo, juegas
         exactamente 5 min por la misma ruta y mismos ajustes, cierras el juego.
      4. Al cerrar el juego la segunda vez, presionas una tecla y el script
         recopila los logs etiquetados por pasada en una carpeta con timestamp.

    Parámetros:
      -DryRun   Imprime rutas, variables y pasos sin abrir el launcher ni lanzar el juego.

    Variables de entorno usadas (todas existen en el código fuente):
      LARP_LOG            environment.rs:65,166  | logging.rs:69
      LARP_LOG_FILE       logging.rs:74
      LARP_HITCH_MS       host.rs:1753-1762      | README.md:217
      LARP_PERF_OVERLAY   overlay/perf.rs:52-56  | environment.rs:85,425
      LARP_DATA_DIR       config.rs:29           | environment.rs:69,204,226
      LARP_CACHE_DIR      config.rs:28           | environment.rs:67,186

    Argumentos de vodka.exe (todos existen en el código fuente):
      run <exe> --execute --console series-s   main.rs:195-225 | windows\launch.rs:37-39

    Perfil 4 GB aplicado por el launcher (profile_safety.rs + main.rs):
      720p, FSR Rendimiento, 30 FPS, FG/RR/RT OFF, modo seguro VRAM.
      Se escribe [profile] en logs/launcher.log con archivo:línea (main.rs:140).

    NOTA: No uses DLSS Enabler, OptiScaler, MFGUnlocker, OBS ni cambies de driver
    en la baseline. No cambies data/cache a carpetas vacías en la medición principal.
#>
[CmdletBinding()]
param(
    [string]$LauncherExe = "$env:LOCALAPPDATA\Temp\opencode\vodka-portable-test\vodka-launcher.exe",
    [string]$GameExe     = "C:\Users\Xamryo\Downloads\GTA6.Xbox.v1.0.2.1-CYBERLEEK\game_scarlett_master.exe",
    [int]$WarmupMinutes  = 2,
    [int]$MeasureMinutes = 5,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------------------
# Helper: escribe un mensaje con color.
# ---------------------------------------------------------------------------
function Write-Msg {
    param([string]$Message, [ConsoleColor]$Color = 'Cyan')
    Write-Host $Message -ForegroundColor $Color
}

# ---------------------------------------------------------------------------
# 0. Comprobaciones previas
# ---------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $LauncherExe -PathType Leaf)) {
    throw "No se encontró vodka-launcher.exe en: $LauncherExe"
}
if (-not (Test-Path -LiteralPath $GameExe -PathType Leaf)) {
    throw "No se encontró game_scarlett_master.exe en: $GameExe"
}

if ($DryRun) {
    $ds = Get-Date -Format "yyyyMMdd-HHmmss"
    Write-Msg "========================================================"
    Write-Msg "  BASELINE VODKA-MONSTER - MODO SECO (DRY-RUN)"
    Write-Msg "  No se abre el launcher ni se lanza el juego."
    Write-Msg "========================================================"
    $m = "  Sesión simulada: " + $ds; Write-Msg $m
    $m = "  Commit:        " + $commit; Write-Msg $m
    $m = "  Launcher:      " + $LauncherExe; Write-Msg $m
    $m = "  Juego:         " + $GameExe; Write-Msg $m
    $m = "  Calentamiento: " + $WarmupMinutes.ToString() + " min (no medido)"; Write-Msg $m
    $m = "  Medición:      " + $MeasureMinutes.ToString() + " min (baseline)"; Write-Msg $m
    $m = "  Carpeta logs:  " + $env:LOCALAPPDATA + "\vodka-baseline-" + $ds; Write-Msg $m
    $m = "  LARP_LOG:      info"; Write-Msg $m
    $m = "  LARP_LOG_FILE: " + $env:LOCALAPPDATA + "\vodka-baseline-" + $ds + "\logs\launcher-session.log"; Write-Msg $m
    $m = "  LARP_HITCH_MS: 50  (frames >= 50 ms, justificado para cap de 30 FPS)"; Write-Msg $m
    $m = "  LARP_PERF_OVERLAY: simple  (FPS, frame-gen, frame time, 1% low ventana reciente)"; Write-Msg $m
    $m = "  LARP_DATA_DIR:   " + $env:LOCALAPPDATA + "\vodka-baseline-" + $ds + "\data"; Write-Msg $m
    $m = "  LARP_CACHE_DIR:  " + $env:LOCALAPPDATA + "\vodka-baseline-" + $ds + "\cache"; Write-Msg $m
    Write-Msg ""
    Write-Msg "  Pasos que se ejecutarían (sin DryRun):"
    Write-Msg "    1. Abrir vodka-launcher.exe"
    Write-Msg "    2. Pasada 1: clic en Play, ~2 min calentamiento, cerrar juego"
    Write-Msg "    3. Pasada 2: clic en Play, 5 min medida, cerrar juego"
    Write-Msg "    4. Recopilar logs etiquetados por pasada"
    Write-Msg "    5. Cerrar launcher"
    Write-Msg ""
    Write-Msg "  Para ejecutar de verdad, quita el parámetro -DryRun."
    Write-Msg "========================================================"
    return
}

$session = Get-Date -Format "yyyyMMdd-HHmmss"
$logRoot = Join-Path $env:LOCALAPPDATA "vodka-baseline-$session"
$logDir  = Join-Path $logRoot "logs"
$dataDir = Join-Path $logRoot "data"
$cacheDir = Join-Path $logRoot "cache"

New-Item -ItemType Directory -Path $logDir -Force | Out-Null
New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null

# Commit/build del launcher (desde el checkout fuente, si existe git)
$commit = $buildId = "desconocido"
$gitDir = "C:\Users\Xamryo\Desktop\vodka-monster-main\vodka-monster-main"
if (Test-Path -LiteralPath "$gitDir\.git" -PathType Container) {
    $commit = (& git -C $gitDir rev-parse --short HEAD 2>$null).Trim()
    if ($LASTEXITCODE -ne 0) { $commit = "desconocido" }
}

# Log default del launcher (para copiar después)
$launcherLogDefault = Join-Path $env:LOCALAPPDATA "app.skuza.vodka\logs\launcher.log"

$m = "========================================================"; Write-Msg $m
$m = "  BASELINE VODKA-MONSTER - RTX 3050 4 GB"; Write-Msg $m
$m = "========================================================"; Write-Msg $m
$m = "  Sesión:        " + $session; Write-Msg $m
$m = "  Commit:        " + $commit; Write-Msg $m
$m = "  Launcher:      " + $LauncherExe; Write-Msg $m
$m = "  Juego:         " + $GameExe; Write-Msg $m
$m = "  Calentamiento: " + $WarmupMinutes.ToString() + " min (no medido)"; Write-Msg $m
$m = "  Medición:      " + $MeasureMinutes.ToString() + " min (baseline)"; Write-Msg $m
$m = "  Carpeta logs:  " + $logDir; Write-Msg $m
$m = "========================================================"; Write-Msg $m

# ---------------------------------------------------------------------------
# 1. Variables de entorno (solo las que existen en el código fuente)
# ---------------------------------------------------------------------------
# LARP_LOG        -> environment.rs:65,166 ; logging.rs:69  (filtro de logging)
# LARP_LOG_FILE   -> logging.rs:74         (mirror del log a ruta absoluta)
# LARP_HITCH_MS   -> host.rs:1753-1762     (umbral ms para reportar hitches;
#                                            se multiplica x1000 -> µs; default 65)
#                 -> Justificación de 50 ms: con cap de 30 FPS el frame normal
#                   dura ~33 ms. Un umbral de 16 ms marcaría casi todos los
#                   frames como hitch. 50 ms detecta solo stutters reales por
#                   encima del cadenciero de 30 fps.
# LARP_PERF_OVERLAY -> overlay/perf.rs:52-56
#                 -> Valores válidos: ""|"0"|"off" = Off;
#                   "mini"|"small"|"simple" = Simple; cualquier otro = Full.
#                 -> Simple muestra: FPS, frame-gen rate, frame time y 1% low
#                   (CHANGELOG.md:553). Ese 1% low es de una ventana reciente
#                   del overlay, NO de toda la sesión. Para 1% low de la
#                   sesión completa hay que calcularlo de los p95/p99 del log
#                   o usar una herramienta externa de frametimes.
# LARP_D3D12_DRED -> NO se usa en la baseline normal.
#                 -> Solo como diagnóstico opcional si hay crash GPU:
#                    host.rs:3275 ; README.md:205
# LARP_DATA_DIR   -> config.rs:29 ; environment.rs:69,204,226
#                 -> Carpeta de esta sesión. NO se vacía entre pasadas: la
#                   caché de shaders se reutiliza.
# LARP_CACHE_DIR  -> config.rs:28 ; environment.rs:67,186
#                 -> Carpeta de esta sesión. Se conserva entre pasadas.

$env:LARP_LOG              = "info"
$env:LARP_LOG_FILE         = Join-Path $logDir "launcher-session.log"
$env:LARP_HITCH_MS         = "50"        # reporta frames >= 50 ms (stutters)
$env:LARP_PERF_OVERLAY     = "simple"    # Simple: FPS, frame-gen, frame time, 1% low (ventana reciente)
$env:LARP_DATA_DIR         = $dataDir
$env:LARP_CACHE_DIR        = $cacheDir

# ---------------------------------------------------------------------------
# 2. Lanzar el launcher. Tú haces clic en Play para cada pasada.
#    El launcher aplica el perfil 4 GB (profile_safety.rs) y escribe [profile]
#    en logs/launcher.log con archivo/línea (main.rs:140).
# ---------------------------------------------------------------------------
Write-Host "  [PASO 0] Abriendo vodka-launcher.exe..." -ForegroundColor Yellow
$launcherProc = Start-Process -FilePath $LauncherExe -PassThru
$m = "  PID launcher: " + $launcherProc.Id.ToString(); Write-Host $m -ForegroundColor Yellow
$m = "  El launcher permanecerá abierto durante ambas pasadas."; Write-Msg $m

$sessionStart = Get-Date

# Función: esperar a que vodka.exe de ESTA sesión inicie y termine.
# Detecta por StartTime posterior al inicio del script y PID nuevo.
function Wait-VodkaProcess {
    param([string]$Label)
    Write-Host "  [$Label] Esperando a que inicies el juego desde el launcher..." -ForegroundColor Yellow
    $watchStart = Get-Date
    $timeout = New-TimeSpan -Minutes 10

    $vodkaProc = $null
    while ($null -eq $vodkaProc) {
        if ((Get-Date) - $watchStart -gt $timeout) {
            throw "Tiempo de espera agotado: no se detectó vodka.exe en 10 min."
        }
        # Buscar procesos vodka iniciados DESPUÉS del inicio de esta sesión
        $candidates = Get-Process -Name "vodka" -ErrorAction SilentlyContinue |
            Where-Object { $_.StartTime -ge $sessionStart.AddSeconds(-5) } |
            Sort-Object StartTime -Descending
        if ($candidates) {
            $vodkaProc = $candidates | Select-Object -First 1
            $m = "  Detectado vodka.exe PID " + $vodkaProc.Id.ToString() + " iniciado a las " + $vodkaProc.StartTime.ToString(); Write-Host $m -ForegroundColor Green
        } else {
            Start-Sleep -Seconds 3
        }
    }

    Write-Host "  Juego iniciado (" + $Label + "). Juega y ciérralo normalmente cuando termines."
    Write-Host "  Presiona cualquier tecla aquí cuando hayas cerrado el juego."
    $null = $host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")

    # Esperar a que el proceso termine (el usuario cerró el juego)
    Write-Host "  Esperando a que el proceso del juego termine..."
    while (-not $vodkaProc.HasExited) {
        Start-Sleep -Seconds 2
        $vodkaProc.Refresh()
    }
    $endTime = Get-Date
    $m = "  Juego terminado (" + $Label + ") a las " + $endTime.ToString(); Write-Host $m -ForegroundColor Green
    return $endTime
}

# Función: capturar porción nueva del log desde un offset de bytes
function Copy-LogSegment {
    param([string]$SourcePath, [string]$DestinationPath, [int64]$StartOffset)
    if (-not (Test-Path -LiteralPath $SourcePath)) {
        Write-Host "  Advertencia: no existe $SourcePath" -ForegroundColor Yellow
        return
    }
    $content = Get-Content -LiteralPath $SourcePath -Encoding UTF8 -ErrorAction SilentlyContinue
    if (-not $content) { return }
    # Contar bytes hasta StartOffset para saltar líneas previas
    $bytes = [System.IO.File]::ReadAllBytes($SourcePath)
    if ($StartOffset -ge $bytes.Length) {
        Write-Host "  Sin líneas nuevas desde la pasada anterior." -ForegroundColor Yellow
        return
    }
    $newBytes = $bytes[$StartOffset..($bytes.Length - 1)]
    $newText = [System.Text.Encoding]::UTF8.GetString($newBytes)
    Set-Content -LiteralPath $DestinationPath -Value $newText -Encoding UTF8
    $lines = ($newText -split "`n").Where({ $_ -ne "" }).Count
    $m = "  Log escrito: " + $DestinationPath + " (" + $lines.ToString() + " líneas nuevas)"; Write-Host $m -ForegroundColor Green
}

# ---------------------------------------------------------------------------
# 3. Pasada 1: calentamiento (no medida)
# ---------------------------------------------------------------------------
Write-Host "========================================================" -ForegroundColor Cyan
$m = "  PASADA 1 - CALENTAMIENTO (" + $WarmupMinutes.ToString() + " min, NO MEDIDO)"; Write-Msg $m
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  ACCIÓN: En la UI del launcher, haz clic en Play."
Write-Host "  Se aplica el perfil 4 GB: 720p, FSR Rendimiento, 30 FPS, FG/RR/RT OFF."
$m = "  Juega ~" + $WarmupMinutes.ToString() + " minutos para calentar shaders y caché."; Write-Host $m
Write-Host "  Cuando termines, CIERRA el juego y presiona una tecla."
Write-Host "========================================================" -ForegroundColor Cyan

# Registrar tamaño del log antes de la pasada 1
$logPath = $env:LARP_LOG_FILE
$offsetBeforeP1 = 0
if (Test-Path -LiteralPath $logPath) {
    $offsetBeforeP1 = (Get-Item $logPath).Length
}

Wait-VodkaProcess "Calentamiento"

# Copiar todo el log de la pasada 1 (desde el inicio)
Copy-LogSegment -SourcePath $logPath -DestinationPath (Join-Path $logDir "pasada1-calentamiento.log") -StartOffset 0

# Registrar tamaño del log después de la pasada 1 (para la pasada 2)
$offsetBeforeP2 = if (Test-Path -LiteralPath $logPath) { (Get-Item $logPath).Length } else { 0 }

# ---------------------------------------------------------------------------
# 4. Pasada 2: baseline medida (5 min)
# ---------------------------------------------------------------------------
Write-Host "========================================================" -ForegroundColor Cyan
$m = "  PASADA 2 - BASELINE MEDIDA (" + $MeasureMinutes.ToString() + " min, MISMA RUTA/AJUSTES)"; Write-Msg $m
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  ACCIÓN: En la UI del launcher, haz clic en Play de nuevo."
Write-Host "  Mismos ajustes que la pasada 1 (perfil 4 GB ya aplicado)."
$m = "  Juega exactamente " + $MeasureMinutes.ToString() + " minutos por la misma ruta."; Write-Host $m
Write-Host "  Al terminar, CIERRA el juego y presiona una tecla."
Write-Host "========================================================" -ForegroundColor Cyan

Wait-VodkaProcess "Baseline medida"

# Copiar solo las líneas nuevas del log (pasada 2)
Copy-LogSegment -SourcePath $logPath -DestinationPath (Join-Path $logDir "pasada2-medicion.log") -StartOffset $offsetBeforeP2

# ---------------------------------------------------------------------------
# 5. Cerrar el launcher (no matar procesos ajenos)
# ---------------------------------------------------------------------------
Write-Host "  [PASO 3] Cerrando vodka-launcher.exe..." -ForegroundColor Yellow
if (-not $launcherProc.HasExited) {
    $launcherProc.CloseMainWindow()
    Start-Sleep -Seconds 3
    if (-not $launcherProc.HasExited) {
        $launcherProc.Kill()
        Write-Host "  Launcher cerrado por fuerza (solo el proceso del launcher, no ajenos)."
    } else {
        Write-Host "  Launcher cerrado normalmente."
    }
}

# ---------------------------------------------------------------------------
# 6. Copiar log default del launcher si existe
# ---------------------------------------------------------------------------
if (Test-Path -LiteralPath $launcherLogDefault) {
    Copy-Item -LiteralPath $launcherLogDefault -Destination (Join-Path $logDir "launcher-default.log") -Force
    Write-Host "  Log default copiado: launcher-default.log"
}

# ---------------------------------------------------------------------------
# 7. Resumen de la sesión
# ---------------------------------------------------------------------------
Write-Host "========================================================" -ForegroundColor Cyan
$m = "  BASELINE COMPLETADA"; Write-Msg $m
Write-Host "========================================================" -ForegroundColor Cyan
$m = "  Sesión:        " + $session; Write-Msg $m
$m = "  Commit:        " + $commit; Write-Msg $m
$m = "  Inicio:        " + $sessionStart.ToString(); Write-Msg $m
$m = "  Fin:           " + (Get-Date).ToString(); Write-Msg $m
$m = "  Carpeta:       " + $logDir; Write-Msg $m
Write-Host ""
$m = "  Archivos generados:"; Write-Msg $m
$m = "    pasada1-calentamiento.log   (log completo de la pasada 1)"; Write-Msg $m
$m = "    pasada2-medicion.log        (solo líneas nuevas de la pasada 2)"; Write-Msg $m
$m = "    launcher-session.log        (log completo de ambas pasadas)"; Write-Msg $m
$m = "    launcher-default.log        (si existía en %LOCALAPPDATA%\larp\logs)"; Write-Msg $m
Write-Host ""
$m = "  Qué debes pegarme ahora:"; Write-Msg $m
$m = "    1. El contenido de pasada2-medicion.log (baseline medida)"; Write-Msg $m
$m = "    2. Si lo deseas, pasada1-calentamiento.log (para comparar caché fría/caliente)"; Write-Msg $m
$m = "    3. Capturas del overlay F9 (Simple) al minuto 5 de la pasada 2"; Write-Msg $m
$m = "    4. Capturas fijas: exterior, humo/partículas, vegetación, reflejos, UI"; Write-Msg $m
$m = "    5. Datos de VRAM máx y temperatura (GPU-Z, HWiNFO64, o lo que uses)"; Write-Msg $m
$m = "    6. Tus ajustes de VODKA (resolución, upscaler, FG, RR, RT, FPS cap)"; Write-Msg $m
Write-Host "========================================================" -ForegroundColor Cyan
