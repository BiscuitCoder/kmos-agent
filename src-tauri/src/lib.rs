use serde::Serialize;
use std::net::TcpListener;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use sysinfo::{Disks, System};
use tauri::{Manager, RunEvent, State, WindowEvent};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

#[derive(Serialize)]
pub struct SystemStats {
    cpu_usage: f32,
    memory_used: u64,
    memory_total: u64,
    disk_used: u64,
    disk_total: u64,
    load_avg_1m: f32,
    uptime_secs: u64,
    cpu_brand: String,
    cpu_count: usize,
}

#[derive(Serialize, Clone)]
pub struct SidecarConfig {
    port: u16,
    token: String,
}

pub struct SysState(pub Mutex<System>);
pub struct SidecarState {
    pub config: SidecarConfig,
    pub child: Mutex<Option<CommandChild>>,
}

#[tauri::command]
fn get_system_stats(state: State<'_, SysState>) -> Result<SystemStats, String> {
    let mut sys = state.0.lock().map_err(|e| e.to_string())?;
    sys.refresh_memory();
    sys.refresh_cpu_usage();

    let cpu_usage = sys.global_cpu_usage();
    let memory_used = sys.used_memory();
    let memory_total = sys.total_memory();
    let disks = Disks::new_with_refreshed_list();
    let root_disk = disks
        .list()
        .iter()
        .find(|d| d.mount_point().to_str() == Some("/"))
        .or_else(|| disks.list().first());
    let (disk_used, disk_total) = root_disk
        .map(|d| {
            let total = d.total_space();
            let avail = d.available_space();
            (total.saturating_sub(avail), total)
        })
        .unwrap_or((0, 0));
    let load_avg_1m = System::load_average().one as f32;
    let uptime_secs = System::uptime();
    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().to_string())
        .unwrap_or_else(|| "Host CPU".to_string());
    let cpu_count = sys.cpus().len();

    Ok(SystemStats {
        cpu_usage,
        memory_used,
        memory_total,
        disk_used,
        disk_total,
        load_avg_1m,
        uptime_secs,
        cpu_brand,
        cpu_count,
    })
}

#[tauri::command]
fn get_sidecar_config(state: State<'_, SidecarState>) -> SidecarConfig {
    state.config.clone()
}

#[tauri::command]
fn open_microphone_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")
            .spawn()
            .map_err(|e| format!("Failed to open macOS microphone settings: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", "ms-settings:privacy-microphone"])
            .spawn()
            .map_err(|e| format!("Failed to open Windows microphone settings: {e}"))?;
        return Ok(());
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Err("Unsupported platform".to_string())
    }
}

fn find_free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map(|a| a.port())
        .unwrap_or(4318)
}

fn make_token() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("aegis-{:x}-{}", nanos, std::process::id())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut sys = System::new_all();
    sys.refresh_all();

    let is_dev = cfg!(debug_assertions);
    let port = if is_dev { 4318 } else { find_free_port() };
    let token = if is_dev { String::new() } else { make_token() };

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(SysState(Mutex::new(sys)))
        .manage(SidecarState {
            config: SidecarConfig {
                port,
                token: token.clone(),
            },
            child: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            get_system_stats,
            get_sidecar_config,
            open_microphone_settings
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.minimize();
            }
        })
        .setup(move |app| {
            if !cfg!(debug_assertions) {
                let sidecar = app
                    .handle()
                    .shell()
                    .sidecar("aegis-sidecar")
                    .map_err(|e| format!("Failed to locate sidecar: {e}"))?
                    .env("AEGIS_PORT", port.to_string())
                    .env("AEGIS_TOKEN", &token);
                let (mut rx, child) = sidecar
                    .spawn()
                    .map_err(|e| format!("Failed to spawn sidecar: {e}"))?;
                tauri::async_runtime::spawn(async move {
                    while let Some(event) = rx.recv().await {
                        match event {
                            CommandEvent::Stderr(line) => {
                                eprintln!("[aegis-sidecar] {}", String::from_utf8_lossy(&line));
                            }
                            CommandEvent::Terminated(payload) => {
                                eprintln!(
                                    "[aegis-sidecar] terminated: code={:?} signal={:?}",
                                    payload.code, payload.signal
                                );
                            }
                            _ => {}
                        }
                    }
                });
                let state = app.state::<SidecarState>();
                *state.child.lock().unwrap() = Some(child);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building KMOS");

    app.run(|app_handle, event| {
        match event {
            RunEvent::Exit => {
                if let Some(state) = app_handle.try_state::<SidecarState>() {
                    if let Ok(mut guard) = state.child.lock() {
                        if let Some(child) = guard.take() {
                            let _ = child.kill();
                        }
                    }
                }
            }
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { .. } => {
                if let Some(window) = app_handle.get_webview_window("main") {
                    let _ = window.unminimize();
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            _ => {}
        }
    });
}
