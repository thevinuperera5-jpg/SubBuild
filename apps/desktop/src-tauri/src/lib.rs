use serde::Serialize;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopProbeResult {
    pub name: String,
    pub size_bytes: u64,
    pub mime_type: String,
    pub duration_seconds: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub codec_supported: bool,
    pub codec_warning: Option<String>,
}

#[tauri::command]
fn probe_video_metadata(file_path: String) -> Result<DesktopProbeResult, String> {
    let path = Path::new(&file_path);
    let metadata = std::fs::metadata(path)
        .map_err(|err| format!("Unable to inspect local video file: {err}"))?;

    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("video")
        .to_string();

    let size_bytes = metadata.len();
    if size_bytes == 0 {
        return Err("Video file is empty (0 bytes).".to_string());
    }

    // Probe metadata using native ffprobe without loading video bytes into memory.
    let output = Command::new("ffprobe")
        .args([
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            &file_path,
        ])
        .output();

    match output {
        Ok(out) if out.status.success() => {
            let parsed: serde_json::Value = serde_json::from_slice(&out.stdout)
                .map_err(|err| format!("Failed to parse ffprobe output: {err}"))?;

            let duration_seconds = parsed["format"]["duration"]
                .as_str()
                .and_then(|s| s.parse::<f64>().ok());

            let video_stream = parsed["streams"]
                .as_array()
                .and_then(|streams| streams.iter().find(|s| s["codec_type"] == "video"));

            let width = video_stream
                .and_then(|s| s["width"].as_u64())
                .and_then(|w| u32::try_from(w).ok());
            let height = video_stream
                .and_then(|s| s["height"].as_u64())
                .and_then(|h| u32::try_from(h).ok());

            Ok(DesktopProbeResult {
                name,
                size_bytes,
                mime_type: String::new(),
                duration_seconds,
                width,
                height,
                codec_supported: video_stream.is_some(),
                codec_warning: if video_stream.is_none() {
                    Some("No video stream detected by native ffprobe.".to_string())
                } else {
                    None
                },
            })
        }
        _ => Ok(DesktopProbeResult {
            name,
            size_bytes,
            mime_type: String::new(),
            duration_seconds: None,
            width: None,
            height: None,
            codec_supported: false,
            codec_warning: Some(
                "Native ffprobe was not available; codec compatibility could not be verified."
                    .to_string(),
            ),
        }),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![probe_video_metadata])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
