use crate::{config::LaunchOptions, hardware::Hardware};
use serde::Serialize;
use std::{
    collections::BTreeMap,
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    panic::Location,
};

/// Umbrales de VRAM (GB) para la selección automática de perfil.
const VRAM_TIER_4GB: f64 = 4.0;
const VRAM_TIER_6GB: f64 = 6.0;
const VRAM_TIER_8GB: f64 = 8.0;

/// Modos de generación de frames admitidos por el runtime (`LARP_FRAME_GENERATION`).
const FG_OFF: &str = "off";
const FG_2X: &str = "2x";
#[allow(dead_code)]
const FG_3X: &str = "3x";
#[allow(dead_code)]
const FG_4X: &str = "4x";

/// Generadores de frame admitidos (`LARP_FRAME_GENERATOR`).
const GEN_DLSS: &str = "dlss";
const GEN_FSR: &str = "fsr";
#[allow(dead_code)]
const GEN_XESS: &str = "xess";

/// Ray Reconstruction (`LARP_RR`).
const RR_OFF: &str = "off";
const RR_ON: &str = "on";

/// Ray tracing (`LARP_RT`, campo `LaunchOptions.rt`).
const RT_OFF: &str = "off";
const RT_HARDWARE: &str = "hardware";

/// Perfil de ajuste derivado del hardware detectado.
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProfileSelection {
    pub tier: String,
    pub reason: String,
    pub vram_safe_mode: bool,
    pub vram_gb: Option<f64>,
    pub resolution: String,
    pub upscaler: String,
    pub upscaler_mode: String,
    pub frame_generator: String,
    pub frame_generation: String,
    pub ray_reconstruction: String,
    pub ray_tracing: String,
    pub frame_rate: String,
}

/// Resultado de aplicar las comprobaciones de seguridad de VRAM sobre una petición.
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SafetyResult {
    pub frame_generation: String,
    pub ray_reconstruction: String,
    pub vram_safe_mode: bool,
    pub reason: String,
    pub frame_generation_forced_off: bool,
    pub ray_reconstruction_forced_off: bool,
}

/// Valores de ajuste que el perfil escribe en `settings.ini` (no son de lanzamiento).
pub(crate) fn profile_settings_changes(profile: &ProfileSelection) -> BTreeMap<String, String> {
    let mut changes = BTreeMap::new();
    changes.insert("upscaler".into(), profile.upscaler.clone());
    changes.insert("upscaler_mode".into(), profile.upscaler_mode.clone());
    changes.insert("frame_generation".into(), profile.frame_generation.clone());
    changes.insert("frame_generator".into(), profile.frame_generator.clone());
    changes.insert("ray_reconstruction".into(), profile.ray_reconstruction.clone());
    changes.insert("frame_rate".into(), profile.frame_rate.clone());
    changes
}

fn profile_4gb() -> ProfileSelection {
    ProfileSelection {
        tier: "4GB".into(),
        reason: "VRAM de 4 GB o menos: FG y RR desactivados por seguridad; 720p + FSR rendimiento."
            .into(),
        vram_safe_mode: true,
        vram_gb: Some(4.0),
        resolution: "1280x720".into(),
        upscaler: GEN_FSR.into(),
        upscaler_mode: "performance".into(),
        frame_generator: GEN_DLSS.into(),
        frame_generation: FG_OFF.into(),
        ray_reconstruction: RR_OFF.into(),
        ray_tracing: RT_OFF.into(),
        frame_rate: "30".into(),
    }
}

fn profile_6gb() -> ProfileSelection {
    ProfileSelection {
        tier: "6GB".into(),
        reason: "VRAM 6 GB: 1080p + DLSS calidad, RT activado, generación de frames desactivada."
            .into(),
        vram_safe_mode: false,
        vram_gb: Some(6.0),
        resolution: "1920x1080".into(),
        upscaler: GEN_DLSS.into(),
        upscaler_mode: "quality".into(),
        frame_generator: GEN_DLSS.into(),
        frame_generation: FG_OFF.into(),
        ray_reconstruction: RR_OFF.into(),
        ray_tracing: RT_HARDWARE.into(),
        frame_rate: "60".into(),
    }
}

fn profile_8gb() -> ProfileSelection {
    ProfileSelection {
        tier: "8GB".into(),
        reason: "VRAM 8 GB: 1080p + DLSS calidad, FG 2x, reconstrucción de rayos activada, RT activado."
            .into(),
        vram_safe_mode: false,
        vram_gb: Some(8.0),
        resolution: "1920x1080".into(),
        upscaler: GEN_DLSS.into(),
        upscaler_mode: "quality".into(),
        frame_generator: GEN_DLSS.into(),
        frame_generation: FG_2X.into(),
        ray_reconstruction: RR_ON.into(),
        ray_tracing: RT_HARDWARE.into(),
        frame_rate: "60".into(),
    }
}

fn profile_12gb_plus() -> ProfileSelection {
    ProfileSelection {
        tier: "12GB+".into(),
        reason: "VRAM 12 GB o más: 1440p + DLSS calidad, FG 2x, reconstrucción de rayos activada, RT activado, 60 FPS."
            .into(),
        vram_safe_mode: false,
        vram_gb: Some(12.0),
        resolution: "2560x1440".into(),
        upscaler: GEN_DLSS.into(),
        upscaler_mode: "quality".into(),
        frame_generator: GEN_DLSS.into(),
        frame_generation: FG_2X.into(),
        ray_reconstruction: RR_ON.into(),
        ray_tracing: RT_HARDWARE.into(),
        frame_rate: "60".into(),
    }
}

fn profile_unknown() -> ProfileSelection {
    ProfileSelection {
        tier: "Desconocido".into(),
        reason: "VRAM desconocida: perfil conservador equivalente a 4 GB, FG y RR desactivados por seguridad."
            .into(),
        vram_safe_mode: true,
        vram_gb: None,
        resolution: "1280x720".into(),
        upscaler: GEN_FSR.into(),
        upscaler_mode: "performance".into(),
        frame_generator: GEN_DLSS.into(),
        frame_generation: FG_OFF.into(),
        ray_reconstruction: RR_OFF.into(),
        ray_tracing: RT_OFF.into(),
        frame_rate: "30".into(),
    }
}

/// Selecciona el perfil de ajuste a partir del hardware real detectado.
///
/// Solo depende del hardware: no lee override manual alguno. El llamante decide
/// si aplicar este perfil automáticamente o respetar un override previo.
pub fn select_profile_by_hardware(hardware: &Hardware) -> ProfileSelection {
    // Clasifica por GB entero redondeado hacia abajo: DXGI reporta ~4.15 GB
    // para tarjetas nominalmente de 4 GB, sin eso caerían fuera del umbral 4 GB.
    let vram_gb = hardware.vram_gb.map(|gb| gb.floor());
    match vram_gb {
        Some(gb) if gb <= VRAM_TIER_4GB => profile_4gb(),
        Some(gb) if gb <= VRAM_TIER_6GB => profile_6gb(),
        Some(gb) if gb <= VRAM_TIER_8GB => profile_8gb(),
        Some(_) => profile_12gb_plus(),
        None => profile_unknown(),
    }
}

/// Pide el modo de generación de frames respetando el modo seguro de VRAM.
///
/// En modo seguro (VRAM <= 4 GB) se devuelve siempre `off` aunque el usuario
/// pida otro modo. Fuera de modo seguro se respeta el pedido manual (`requested`)
/// si es válido; si no, el valor del perfil seleccionado.
#[allow(dead_code)]
pub fn request_frame_generator(selection: &ProfileSelection, requested: Option<&str>) -> String {
    if selection.vram_safe_mode {
        return FG_OFF.into();
    }
    match requested {
        Some(FG_OFF | FG_2X | FG_3X | FG_4X) => requested.unwrap().into(),
        Some(_) => selection.frame_generation.clone(),
        None => selection.frame_generation.clone(),
    }
}

/// Pide la reconstrucción de rayos respetando el modo seguro de VRAM.
///
/// En modo seguro (VRAM <= 4 GB) se devuelve siempre `off`. Fuera de modo
/// seguro se respeta el pedido manual si es válido; si no, el valor del perfil.
#[allow(dead_code)]
pub fn request_ray_reconstruction(selection: &ProfileSelection, requested: Option<&str>) -> String {
    if selection.vram_safe_mode {
        return RR_OFF.into();
    }
    match requested {
        Some(RR_ON | RR_OFF) => requested.unwrap().into(),
        _ => selection.ray_reconstruction.clone(),
    }
}

/// Aplica las comprobaciones de seguridad de VRAM sobre una petición de FG/RR.
///
/// VRAM <= 4 GB obliga a FG off, RR off y marca `vram_safe_mode`. Fuera de ese
/// umbral se conservan los valores pedidos.
pub fn apply_vram_safety_checks(
    vram_gb: Option<f64>,
    frame_generation: &str,
    ray_reconstruction: &str,
) -> SafetyResult {
    let unsafe_vram = vram_gb.map_or(true, |gb| gb <= VRAM_TIER_4GB);
    if unsafe_vram {
        SafetyResult {
            frame_generation: FG_OFF.into(),
            ray_reconstruction: RR_OFF.into(),
            vram_safe_mode: true,
            reason: "VRAM de 4 GB o menos: FG y RR desactivados por seguridad (modo seguro VRAM)."
                .into(),
            frame_generation_forced_off: frame_generation != FG_OFF,
            ray_reconstruction_forced_off: ray_reconstruction != RR_OFF,
        }
    } else {
        SafetyResult {
            frame_generation: frame_generation.into(),
            ray_reconstruction: ray_reconstruction.into(),
            vram_safe_mode: false,
            reason: "Sin restricciones de VRAM: se respeta el perfil seleccionado.".into(),
            frame_generation_forced_off: false,
            ray_reconstruction_forced_off: false,
        }
    }
}

/// Escribe una línea de log del perfil aplicado para este lanzamiento.
/// No contiene rutas personales: solo GPU, VRAM, perfil, motivo, resolución,
/// upscaler, FG, RR, límite de FPS, ray tracing, override y seguridad.
pub fn log_profile_application(
    selection: &ProfileSelection,
    hardware: &Hardware,
    log_path: &Path,
    override_applied: bool,
    location: &Location<'static>,
) -> std::io::Result<()> {
    if let Some(parent) = log_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let line = format!(
        "[profile] {}:{}: gpu={:?} vram_gb={:?} vram_bytes={:?} tier={} reason={} resolution={} upscaler={} upscaler_mode={} frame_generator={} frame_generation={} ray_reconstruction={} ray_tracing={} frame_rate={} override_applied={} vram_safe_mode={}\n",
        location.file(),
        location.line(),
        hardware.gpu,
        hardware.vram_gb,
        hardware.vram_bytes,
        selection.tier,
        selection.reason,
        selection.resolution,
        selection.upscaler,
        selection.upscaler_mode,
        selection.frame_generator,
        selection.frame_generation,
        selection.ray_reconstruction,
        selection.ray_tracing,
        selection.frame_rate,
        override_applied,
        selection.vram_safe_mode,
    );
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_path)?
        .write_all(line.as_bytes())?;
    Ok(())
}

/// Resume efectivo de un lanzamiento para el log de run: lo que llega al runtime.
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LaunchSummary {
    pub gpu: Option<String>,
    pub vram_gb: Option<f64>,
    pub tier: String,
    pub reason: String,
    pub resolution: String,
    pub upscaler: String,
    pub frame_generation: String,
    pub ray_reconstruction: String,
    pub frame_rate: String,
    pub ray_tracing: String,
    pub override_applied: bool,
    pub vram_safe_mode: bool,
}

/// Escribe el resumen del lanzamiento (run) al log del launcher.
pub fn log_launch_summary(
    summary: &LaunchSummary,
    log_path: &Path,
    location: &Location<'static>,
) -> std::io::Result<()> {
    if let Some(parent) = log_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let line = format!(
        "[launch] {}:{}: gpu={:?} vram_gb={:?} tier={} reason={} resolution={} upscaler={} frame_generation={} ray_reconstruction={} frame_rate={} ray_tracing={} override_applied={} vram_safe_mode={}\n",
        location.file(),
        location.line(),
        summary.gpu,
        summary.vram_gb,
        summary.tier,
        summary.reason,
        summary.resolution,
        summary.upscaler,
        summary.frame_generation,
        summary.ray_reconstruction,
        summary.frame_rate,
        summary.ray_tracing,
        summary.override_applied,
        summary.vram_safe_mode,
    );
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_path)?
        .write_all(line.as_bytes())?;
    Ok(())
}

/// Devuelve el directorio de logs del launcher junto a la base de configuración.
pub fn launcher_log_path(base: &Path) -> PathBuf {
    base.join("logs").join("launcher.log")
}

/// Los valores de `LaunchOptions` que el perfil toca directamente.
pub fn apply_profile_to_launch_options(launch: &mut LaunchOptions, profile: &ProfileSelection) {
    launch.profile_tier = Some(profile.tier.clone());
    launch.profile_reason = Some(profile.reason.clone());
    launch.vram_safe_mode = profile.vram_safe_mode;
    launch.resolution = profile.resolution.clone();
    launch.rt = profile.ray_tracing.clone();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hardware_with_vram_gb(gb: Option<f64>) -> Hardware {
        Hardware {
            gpu: gb.map(|_| "NVIDIA GeForce RTX 3050".into()),
            vendor_id: Some(0x10de),
            vram_bytes: gb.map(|gb| (gb * 1_000_000_000.0) as usize),
            vram_gb: gb,
            logical_cores: 8,
            os: "Windows 10".into(),
            driver: Some("572.16".into()),
        }
    }

    #[test]
    fn select_profile_4gb_forces_fg_rr_off_and_safe_mode() {
        let hardware = hardware_with_vram_gb(Some(4.0));
        let profile = select_profile_by_hardware(&hardware);
        assert_eq!(profile.tier, "4GB");
        assert!(profile.vram_safe_mode);
        assert_eq!(profile.frame_generation, "off");
        assert_eq!(profile.ray_reconstruction, "off");
        assert_eq!(profile.ray_tracing, "off");
        assert_eq!(profile.resolution, "1280x720");
        assert!(!profile.reason.is_empty());
    }

    #[test]
    fn select_profile_4_15gb_laptop_falls_back_to_4gb_safe_mode() {
        // DXGI reporta ~4.15 GB para una RTX 3050 nominalmente de 4 GB.
        let hardware = hardware_with_vram_gb(Some(4.154458112));
        let profile = select_profile_by_hardware(&hardware);
        assert_eq!(profile.tier, "4GB");
        assert!(profile.vram_safe_mode);
        assert_eq!(profile.frame_generation, "off");
        assert_eq!(profile.ray_reconstruction, "off");
        assert_eq!(profile.ray_tracing, "off");
        assert_eq!(profile.resolution, "1280x720");
        // El perfil reporta 4.0 (valor del tier); el hardware real (4.154) se
        // conserva en Hardware y se loggea por separado.
        assert_eq!(profile.vram_gb, Some(4.0));
    }

    #[test]
    fn select_profile_6gb_keeps_rt_on_no_safe_mode() {
        let hardware = hardware_with_vram_gb(Some(6.0));
        let profile = select_profile_by_hardware(&hardware);
        assert_eq!(profile.tier, "6GB");
        assert!(!profile.vram_safe_mode);
        assert_eq!(profile.ray_tracing, "hardware");
        assert_eq!(profile.frame_rate, "60");
    }

    #[test]
    fn select_profile_8gb_enables_fg_and_rr() {
        let hardware = hardware_with_vram_gb(Some(8.0));
        let profile = select_profile_by_hardware(&hardware);
        assert_eq!(profile.tier, "8GB");
        assert!(!profile.vram_safe_mode);
        assert_eq!(profile.frame_generation, "2x");
        assert_eq!(profile.ray_reconstruction, "on");
        assert_eq!(profile.resolution, "1920x1080");
    }

    #[test]
    fn select_profile_12gb_plus_uses_1440p() {
        let hardware = hardware_with_vram_gb(Some(12.0));
        let profile = select_profile_by_hardware(&hardware);
        assert_eq!(profile.tier, "12GB+");
        assert!(!profile.vram_safe_mode);
        assert_eq!(profile.resolution, "2560x1440");
        assert_eq!(profile.frame_generation, "2x");
        assert_eq!(profile.ray_reconstruction, "on");
    }

    #[test]
    fn select_profile_unknown_vram_is_conservative() {
        let hardware = hardware_with_vram_gb(None);
        let profile = select_profile_by_hardware(&hardware);
        assert_eq!(profile.tier, "Desconocido");
        assert!(profile.vram_safe_mode);
        assert_eq!(profile.frame_generation, "off");
        assert_eq!(profile.ray_reconstruction, "off");
        assert_eq!(profile.vram_gb, None);
    }

    #[test]
    fn request_frame_generator_blocks_fg_in_safe_mode() {
        let hw = hardware_with_vram_gb(Some(4.0));
        let sel = select_profile_by_hardware(&hw);
        // El usuario pide FG 2x en 4 GB: modo seguro lo bloquea.
        assert_eq!(request_frame_generator(&sel, Some("2x")), "off");
        assert_eq!(request_frame_generator(&sel, None), "off");
    }

    #[test]
    fn request_ray_reconstruction_blocks_rr_in_safe_mode() {
        let hw = hardware_with_vram_gb(Some(4.0));
        let sel = select_profile_by_hardware(&hw);
        assert_eq!(request_ray_reconstruction(&sel, Some("on")), "off");
        assert_eq!(request_ray_reconstruction(&sel, None), "off");
    }

    #[test]
    fn request_frame_generator_respects_manual_outside_safe_mode() {
        let hw = hardware_with_vram_gb(Some(8.0));
        let sel = select_profile_by_hardware(&hw);
        assert_eq!(request_frame_generator(&sel, Some("4x")), "4x");
        assert_eq!(request_frame_generator(&sel, None), "2x");
    }

    #[test]
    fn request_ray_reconstruction_respects_manual_outside_safe_mode() {
        let hw = hardware_with_vram_gb(Some(8.0));
        let sel = select_profile_by_hardware(&hw);
        assert_eq!(request_ray_reconstruction(&sel, Some("off")), "off");
        assert_eq!(request_ray_reconstruction(&sel, None), "on");
    }

    #[test]
    fn apply_vram_safety_checks_forces_off_at_4gb() {
        let result = apply_vram_safety_checks(Some(4.0), "2x", "on");
        assert!(result.vram_safe_mode);
        assert_eq!(result.frame_generation, "off");
        assert_eq!(result.ray_reconstruction, "off");
        assert!(result.frame_generation_forced_off);
        assert!(result.ray_reconstruction_forced_off);
        assert!(!result.reason.is_empty());
    }

    #[test]
    fn apply_vram_safety_checks_passes_through_above_4gb() {
        let result = apply_vram_safety_checks(Some(8.0), "2x", "on");
        assert!(!result.vram_safe_mode);
        assert_eq!(result.frame_generation, "2x");
        assert_eq!(result.ray_reconstruction, "on");
        assert!(!result.frame_generation_forced_off);
        assert!(!result.ray_reconstruction_forced_off);
    }

    #[test]
    fn apply_vram_safety_checks_unknown_vram_is_safe() {
        let result = apply_vram_safety_checks(None, "2x", "on");
        assert!(result.vram_safe_mode);
        assert_eq!(result.frame_generation, "off");
        assert_eq!(result.ray_reconstruction, "off");
    }

    #[test]
    fn log_profile_application_writes_one_line_with_call_site() {
        let temp = tempfile::tempdir().unwrap();
        let log_path = temp.path().join("launcher.log");
        let hardware = hardware_with_vram_gb(Some(4.0));
        let profile = select_profile_by_hardware(&hardware);
        let location = Location::caller();
        assert!(log_profile_application(&profile, &hardware, &log_path, false, location).is_ok());
        let contents = fs::read_to_string(&log_path).unwrap();
        assert!(contents.contains("[profile]"));
        assert!(contents.contains(&format!("{}:{}", location.file(), location.line())));
        assert!(contents.contains("tier=4GB"));
        assert!(contents.contains("vram_safe_mode=true"));
        // Sin rutas personales.
        assert!(!contents.contains("Users:"));
        assert!(!contents.contains("\\Desktop\\"));
    }

    #[test]
    fn apply_profile_to_launch_options_sets_profile_fields() {
        let mut launch = LaunchOptions::default();
        let profile = select_profile_by_hardware(&hardware_with_vram_gb(Some(6.0)));
        apply_profile_to_launch_options(&mut launch, &profile);
        assert_eq!(launch.profile_tier.as_deref(), Some("6GB"));
        assert_eq!(launch.vram_safe_mode, false);
        assert_eq!(launch.resolution, "1920x1080");
        assert_eq!(launch.rt, "hardware");
    }
}
