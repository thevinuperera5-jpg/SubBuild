use std::path::Path;

fn is_allowed_subtitle_extension(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    matches!(ext.as_str(), "srt" | "vtt" | "ass" | "ssa")
}

#[tauri::command]
pub fn save_subtitle_file(file_path: String, content: String) -> Result<(), String> {
    let path = Path::new(&file_path);
    if !is_allowed_subtitle_extension(path) {
        return Err(
            "Unsupported subtitle file extension. Allowed: .srt, .vtt, .ass, .ssa"
                .to_string(),
        );
    }

    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|err| format!("Failed to prepare target directory: {err}"))?;
        }
    }

    std::fs::write(path, content.as_bytes())
        .map_err(|err| format!("Failed to save subtitle file: {err}"))
}

#[tauri::command]
pub fn read_subtitle_file(file_path: String) -> Result<String, String> {
    let path = Path::new(&file_path);
    if !is_allowed_subtitle_extension(path) {
        return Err(
            "Unsupported subtitle file extension. Allowed: .srt, .vtt, .ass, .ssa"
                .to_string(),
        );
    }
    std::fs::read_to_string(path)
        .map_err(|err| format!("Failed to read subtitle file: {err}"))
}
