use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageUsageInfo {
    pub platform: String,
    pub location_label: String,
    pub project_count: usize,
    pub temp_file_count: usize,
    pub temp_bytes: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClearTempResult {
    pub removed_files: usize,
}

fn sanitize_provider_id(id: &str) -> Result<String, String> {
    if id.is_empty()
        || id.len() > 64
        || !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid provider identifier.".to_string());
    }
    Ok(id.to_string())
}

fn settings_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;
    std::fs::create_dir_all(&base)
        .map_err(|err| format!("Failed to prepare app data directory: {err}"))?;
    Ok(base.join("settings.json"))
}

fn credentials_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_local_data_dir()
        .map_err(|err| format!("Failed to resolve local data directory: {err}"))?;
    let dir = base.join("credentials");
    std::fs::create_dir_all(&dir)
        .map_err(|err| format!("Failed to prepare credentials directory: {err}"))?;
    Ok(dir)
}

#[tauri::command]
pub fn save_app_settings(app: tauri::AppHandle, json_content: String) -> Result<(), String> {
    let path = settings_file_path(&app)?;
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, json_content.as_bytes())
        .map_err(|err| format!("Failed to write settings file: {err}"))?;
    std::fs::rename(&tmp, &path)
        .map_err(|err| format!("Failed to finalize settings file: {err}"))
}

#[tauri::command]
pub fn load_app_settings(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = settings_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&path)
        .map(Some)
        .map_err(|err| format!("Failed to read settings file: {err}"))
}

#[tauri::command]
pub fn get_storage_usage(app: tauri::AppHandle) -> Result<StorageUsageInfo, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;
    let projects_dir = base.join("projects");
    let project_count = std::fs::read_dir(&projects_dir)
        .map(|entries| {
            entries
                .flatten()
                .filter(|e| {
                    e.path()
                        .file_name()
                        .and_then(|n| n.to_str())
                        .map(|n| n.ends_with(".subly.json"))
                        .unwrap_or(false)
                })
                .count()
        })
        .unwrap_or(0);

    let mut temp_file_count = 0usize;
    let mut temp_bytes = 0u64;
    for dir_name in ["subly-audio", "subly-export"] {
        let dir = std::env::temp_dir().join(dir_name);
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                if let Ok(meta) = entry.metadata() {
                    if meta.is_file() {
                        temp_file_count += 1;
                        temp_bytes += meta.len();
                    }
                }
            }
        }
    }

    Ok(StorageUsageInfo {
        platform: "desktop".to_string(),
        location_label: base.to_string_lossy().to_string(),
        project_count,
        temp_file_count,
        temp_bytes,
    })
}

#[tauri::command]
pub fn clear_temp_files() -> Result<ClearTempResult, String> {
    let mut removed_files = 0usize;
    for dir_name in ["subly-audio", "subly-export"] {
        let dir = std::env::temp_dir().join(dir_name);
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() && std::fs::remove_file(&path).is_ok() {
                    removed_files += 1;
                }
            }
        }
    }
    Ok(ClearTempResult { removed_files })
}

#[tauri::command]
pub fn store_api_credential(
    app: tauri::AppHandle,
    provider_id: String,
    api_key: String,
) -> Result<(), String> {
    let safe_id = sanitize_provider_id(&provider_id)?;
    let dir = credentials_dir(&app)?;
    let path = dir.join(format!("{safe_id}.key"));
    std::fs::write(&path, api_key.as_bytes())
        .map_err(|err| format!("Failed to store credential: {err}"))
}

#[tauri::command]
pub fn get_api_credential(
    app: tauri::AppHandle,
    provider_id: String,
) -> Result<Option<String>, String> {
    let safe_id = sanitize_provider_id(&provider_id)?;
    let path = credentials_dir(&app)?.join(format!("{safe_id}.key"));
    if !path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&path)
        .map(Some)
        .map_err(|err| format!("Failed to read credential: {err}"))
}

#[tauri::command]
pub fn delete_api_credential(
    app: tauri::AppHandle,
    provider_id: String,
) -> Result<(), String> {
    let safe_id = sanitize_provider_id(&provider_id)?;
    let path = credentials_dir(&app)?.join(format!("{safe_id}.key"));
    if path.exists() {
        std::fs::remove_file(&path)
            .map_err(|err| format!("Failed to delete credential: {err}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn clear_all_api_credentials(app: tauri::AppHandle) -> Result<(), String> {
    let dir = credentials_dir(&app)?;
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().and_then(|e| e.to_str()) == Some("key") {
                let _ = std::fs::remove_file(path);
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn list_api_credential_ids(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let dir = credentials_dir(&app)?;
    let mut ids = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            if let Some(name) = entry.path().file_name().and_then(|n| n.to_str()) {
                if let Some(id) = name.strip_suffix(".key") {
                    ids.push(id.to_string());
                }
            }
        }
    }
    Ok(ids)
}
