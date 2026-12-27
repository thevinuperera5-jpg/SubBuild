use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopProjectEntry {
    pub id: String,
    pub json_content: String,
    pub has_recovery: bool,
}

fn sanitize_project_id(id: &str) -> Result<String, String> {
    if id.is_empty()
        || id.len() > 128
        || !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid project ID.".to_string());
    }
    Ok(id.to_string())
}

fn projects_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data directory: {err}"))?;
    let root = base.join("projects");
    std::fs::create_dir_all(root.join("recovery"))
        .map_err(|err| format!("Failed to create recovery directory: {err}"))?;
    std::fs::create_dir_all(root.join("backups"))
        .map_err(|err| format!("Failed to create backups directory: {err}"))?;
    Ok(root)
}

fn atomic_write(path: &PathBuf, content: &str) -> Result<(), String> {
    let tmp_path = path.with_extension("tmp");
    std::fs::write(&tmp_path, content.as_bytes())
        .map_err(|err| format!("Failed to write project file: {err}"))?;
    std::fs::rename(&tmp_path, path)
        .map_err(|err| format!("Failed to finalize project file: {err}"))?;
    Ok(())
}

#[tauri::command]
pub fn save_project_file(
    app: tauri::AppHandle,
    id: String,
    json_content: String,
) -> Result<(), String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    let project_path = root.join(format!("{safe_id}.subly.json"));
    let backup_path = root.join("backups").join(format!("{safe_id}.subly.json"));

    if project_path.exists() {
        let _ = std::fs::copy(&project_path, &backup_path);
    }

    atomic_write(&project_path, &json_content)
}

#[tauri::command]
pub fn load_project_file(
    app: tauri::AppHandle,
    id: String,
) -> Result<Option<String>, String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    let project_path = root.join(format!("{safe_id}.subly.json"));
    if !project_path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&project_path)
        .map(Some)
        .map_err(|err| format!("Failed to read project file: {err}"))
}

#[tauri::command]
pub fn list_project_files(
    app: tauri::AppHandle,
) -> Result<Vec<DesktopProjectEntry>, String> {
    let root = projects_root(&app)?;
    let recovery_dir = root.join("recovery");
    let entries = std::fs::read_dir(&root)
        .map_err(|err| format!("Failed to read projects directory: {err}"))?;

    let mut result = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(file_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let Some(id) = file_name.strip_suffix(".subly.json") else {
            continue;
        };
        if let Ok(json_content) = std::fs::read_to_string(&path) {
            let has_recovery = recovery_dir.join(format!("{id}.subly.json")).exists();
            result.push(DesktopProjectEntry {
                id: id.to_string(),
                json_content,
                has_recovery,
            });
        }
    }

    Ok(result)
}

#[tauri::command]
pub fn delete_project_file(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    for path in [
        root.join(format!("{safe_id}.subly.json")),
        root.join("recovery").join(format!("{safe_id}.subly.json")),
        root.join("backups").join(format!("{safe_id}.subly.json")),
    ] {
        if path.exists() {
            std::fs::remove_file(&path)
                .map_err(|err| format!("Failed to remove project file: {err}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn save_recovery_file(
    app: tauri::AppHandle,
    id: String,
    json_content: String,
) -> Result<(), String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    let recovery_path = root.join("recovery").join(format!("{safe_id}.subly.json"));
    atomic_write(&recovery_path, &json_content)
}

#[tauri::command]
pub fn load_recovery_file(
    app: tauri::AppHandle,
    id: String,
) -> Result<Option<String>, String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    let recovery_path = root.join("recovery").join(format!("{safe_id}.subly.json"));
    if !recovery_path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&recovery_path)
        .map(Some)
        .map_err(|err| format!("Failed to read recovery file: {err}"))
}

#[tauri::command]
pub fn clear_recovery_file(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    let recovery_path = root.join("recovery").join(format!("{safe_id}.subly.json"));
    if recovery_path.exists() {
        std::fs::remove_file(&recovery_path)
            .map_err(|err| format!("Failed to clear recovery file: {err}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn load_backup_file(
    app: tauri::AppHandle,
    id: String,
) -> Result<Option<String>, String> {
    let safe_id = sanitize_project_id(&id)?;
    let root = projects_root(&app)?;
    let backup_path = root.join("backups").join(format!("{safe_id}.subly.json"));
    if !backup_path.exists() {
        return Ok(None);
    }
    std::fs::read_to_string(&backup_path)
        .map(Some)
        .map_err(|err| format!("Failed to read backup file: {err}"))
}
