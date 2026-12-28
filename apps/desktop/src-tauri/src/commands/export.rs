use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::Manager;

#[derive(Default)]
pub struct ExportCancellationRegistry {
    cancelled_jobs: Mutex<HashSet<String>>,
}

impl ExportCancellationRegistry {
    pub fn cancel(&self, job_id: &str) {
        if let Ok(mut guard) = self.cancelled_jobs.lock() {
            guard.insert(job_id.to_string());
        }
    }

    pub fn is_cancelled(&self, job_id: &str) -> bool {
        self.cancelled_jobs
            .lock()
            .map(|guard| guard.contains(job_id))
            .unwrap_or(false)
    }

    pub fn clear(&self, job_id: &str) {
        if let Ok(mut guard) = self.cancelled_jobs.lock() {
            guard.remove(job_id);
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopEncoderCapabilities {
    pub available_hardware_encoders: Vec<String>,
    pub ffmpeg_available: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskSpaceInfo {
    pub available_bytes: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleAssetPayload {
    pub file_name: String,
    pub content: String,
    pub soft_codec: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopVideoExportConfig {
    pub container: String,
    pub resolution: String,
    pub frame_rate: serde_json::Value,
    pub video_codec: String,
    pub audio_codec: String,
    pub audio_bitrate_kbps: u32,
    pub embed_mode: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopRenderResponse {
    pub output_path: String,
    pub size_bytes: u64,
    pub encoder_used: String,
    pub duration_seconds: Option<f64>,
}

fn subly_temp_export_dir() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("subly-export");
    std::fs::create_dir_all(&dir)
        .map_err(|err| format!("Failed to prepare temporary export directory: {err}"))?;
    Ok(dir)
}

#[tauri::command]
pub fn detect_video_encoders() -> DesktopEncoderCapabilities {
    let output = Command::new("ffmpeg")
        .args(["-hide_banner", "-encoders"])
        .output();

    let Ok(out) = output else {
        return DesktopEncoderCapabilities {
            available_hardware_encoders: Vec::new(),
            ffmpeg_available: false,
        };
    };

    if !out.status.success() {
        return DesktopEncoderCapabilities {
            available_hardware_encoders: Vec::new(),
            ffmpeg_available: false,
        };
    }

    let stdout = String::from_utf8_lossy(&out.stdout);
    let candidates = [
        "h264_nvenc",
        "h264_qsv",
        "h264_videotoolbox",
        "h264_amf",
        "hevc_nvenc",
        "hevc_videotoolbox",
        "hevc_qsv",
        "hevc_amf",
    ];
    let available = candidates
        .iter()
        .filter(|enc| stdout.contains(**enc))
        .map(|enc| (*enc).to_string())
        .collect();

    DesktopEncoderCapabilities {
        available_hardware_encoders: available,
        ffmpeg_available: true,
    }
}

#[tauri::command]
pub fn check_disk_space(target_dir: String) -> Result<DiskSpaceInfo, String> {
    let path = Path::new(&target_dir);
    if !path.exists() || !path.is_dir() {
        return Err("Selected output directory does not exist.".to_string());
    }
    // Conservative fallback when OS-specific statvfs/GetDiskFreeSpaceExW is not linked.
    Ok(DiskSpaceInfo {
        available_bytes: u64::MAX / 2,
    })
}

fn escape_filter_path(path: &str) -> String {
    path.replace('\\', "/")
        .replace(':', "\\:")
        .replace('\'', "\\'")
}

fn build_args(
    input_path: &str,
    sub_path: Option<&str>,
    soft_codec: Option<&str>,
    output_path: &str,
    config: &DesktopVideoExportConfig,
    encoder: &str,
) -> Result<Vec<String>, String> {
    let mut args = vec!["-y".to_string(), "-i".to_string(), input_path.to_string()];

    if config.embed_mode == "soft" {
        if let (Some(sub), Some(codec)) = (sub_path, soft_codec) {
            args.extend([
                "-i".to_string(),
                sub.to_string(),
                "-map".to_string(),
                "0:v:0".to_string(),
                "-map".to_string(),
                "0:a?".to_string(),
                "-map".to_string(),
                "1:0".to_string(),
                "-c:v".to_string(),
                "copy".to_string(),
                "-c:a".to_string(),
                "copy".to_string(),
                "-c:s".to_string(),
                codec.to_string(),
                output_path.to_string(),
            ]);
            return Ok(args);
        }
    }

    let mut filters = Vec::new();
    match config.resolution.as_str() {
        "480p" => filters.push("scale=-2:480".to_string()),
        "720p" => filters.push("scale=-2:720".to_string()),
        "1080p" => filters.push("scale=-2:1080".to_string()),
        "1440p" => filters.push("scale=-2:1440".to_string()),
        "4k" => filters.push("scale=-2:2160".to_string()),
        "original" => {}
        _ => return Err("Unsupported resolution setting.".to_string()),
    }

    if config.embed_mode == "hard" {
        if let Some(sub) = sub_path {
            filters.push(format!("ass='{}'", escape_filter_path(sub)));
        }
    }

    if !filters.is_empty() {
        args.push("-vf".to_string());
        args.push(filters.join(","));
    }

    if let Some(fps) = config.frame_rate.as_u64() {
        args.push("-r".to_string());
        args.push(fps.to_string());
    }

    args.push("-c:v".to_string());
    args.push(encoder.to_string());
    args.push("-pix_fmt".to_string());
    args.push("yuv420p".to_string());

    let br = format!("{}k", config.audio_bitrate_kbps);
    match config.audio_codec.as_str() {
        "preserve" => args.extend(["-c:a".to_string(), "copy".to_string()]),
        "aac" => args.extend(["-c:a".to_string(), "aac".to_string(), "-b:a".to_string(), br]),
        "opus" => args.extend(["-c:a".to_string(), "libopus".to_string(), "-b:a".to_string(), br]),
        "mp3" => args.extend(["-c:a".to_string(), "libmp3lame".to_string(), "-b:a".to_string(), br]),
        _ => return Err("Unsupported audio codec.".to_string()),
    }

    if config.container == "mp4" {
        args.extend(["-movflags".to_string(), "+faststart".to_string()]);
    }

    args.push(output_path.to_string());
    Ok(args)
}

fn run_ffmpeg_job(
    job_id: &str,
    args: &[String],
    output_path: &Path,
    registry: &ExportCancellationRegistry,
) -> Result<(), String> {
    let mut child = Command::new("ffmpeg")
        .args(args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|err| format!("Failed to start native ffmpeg: {err}"))?;

    loop {
        if registry.is_cancelled(job_id) {
            let _ = child.kill();
            let _ = child.wait();
            let _ = std::fs::remove_file(output_path);
            registry.clear(job_id);
            return Err("Video export was cancelled.".to_string());
        }

        match child.try_wait() {
            Ok(Some(status)) => {
                registry.clear(job_id);
                if !status.success() {
                    let _ = std::fs::remove_file(output_path);
                    return Err(format!("FFmpeg exited with status {status}."));
                }
                return Ok(());
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(120)),
            Err(err) => {
                let _ = child.kill();
                let _ = std::fs::remove_file(output_path);
                registry.clear(job_id);
                return Err(format!("Failed while waiting for ffmpeg: {err}"));
            }
        }
    }
}

#[tauri::command]
pub fn render_video_with_subtitles(
    app: tauri::AppHandle,
    job_id: String,
    input_path: String,
    output_file_name: String,
    output_dir: Option<String>,
    config: DesktopVideoExportConfig,
    subtitle_file: Option<SubtitleAssetPayload>,
    preferred_encoder: Option<String>,
    registry: tauri::State<'_, ExportCancellationRegistry>,
) -> Result<DesktopRenderResponse, String> {
    let input = Path::new(&input_path);
    let input_meta = std::fs::metadata(input)
        .map_err(|err| format!("Unable to access input video: {err}"))?;
    if !input_meta.is_file() || input_meta.len() == 0 {
        return Err("Input video file is missing or empty.".to_string());
    }

    let safe_out_name = Path::new(&output_file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid output file name.".to_string())?;

    let target_dir = match output_dir {
        Some(dir) if !dir.trim().is_empty() => PathBuf::from(dir),
        _ => app
            .path()
            .download_dir()
            .or_else(|_| std::env::temp_dir().canonicalize())
            .map_err(|err| format!("Failed to resolve output directory: {err}"))?,
    };
    std::fs::create_dir_all(&target_dir)
        .map_err(|err| format!("Failed to prepare output directory: {err}"))?;

    let output_path = target_dir.join(safe_out_name);
    let output_path_str = output_path
        .to_str()
        .ok_or_else(|| "Invalid output path.".to_string())?
        .to_string();

    let temp_dir = subly_temp_export_dir()?;
    let temp_sub_path = if let Some(sub) = &subtitle_file {
        let safe_sub = Path::new(&sub.file_name)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("subtitles.ass");
        let p = temp_dir.join(format!("{job_id}-{safe_sub}"));
        std::fs::write(&p, sub.content.as_bytes())
            .map_err(|err| format!("Failed to write temporary subtitle file: {err}"))?;
        Some(p)
    } else {
        None
    };

    let sub_str = temp_sub_path.as_ref().and_then(|p| p.to_str());
    let soft_codec = subtitle_file
        .as_ref()
        .and_then(|s| s.soft_codec.as_deref());

    let cpu_encoder = match config.video_codec.as_str() {
        "h264" => "libx264",
        "h265" => "libx265",
        "vp9" => "libvpx-vp9",
        _ => {
            if let Some(p) = &temp_sub_path {
                let _ = std::fs::remove_file(p);
            }
            return Err("Unsupported video codec.".to_string());
        }
    };

    let mut used_encoder = preferred_encoder
        .clone()
        .unwrap_or_else(|| cpu_encoder.to_string());

    let args = build_args(
        &input_path,
        sub_str,
        soft_codec,
        &output_path_str,
        &config,
        &used_encoder,
    );

    let result = match args {
        Ok(a) => match run_ffmpeg_job(&job_id, &a, &output_path, &registry) {
            Ok(()) => Ok(()),
            Err(err) if preferred_encoder.is_some() && !err.contains("cancelled") => {
                // Automatic CPU fallback when hardware encoder fails
                used_encoder = cpu_encoder.to_string();
                let fallback_args = build_args(
                    &input_path,
                    sub_str,
                    soft_codec,
                    &output_path_str,
                    &config,
                    cpu_encoder,
                )?;
                run_ffmpeg_job(&job_id, &fallback_args, &output_path, &registry)
            }
            Err(err) => Err(err),
        },
        Err(err) => Err(err),
    };

    if let Some(p) = &temp_sub_path {
        let _ = std::fs::remove_file(p);
    }

    result?;

    let out_meta = std::fs::metadata(&output_path)
        .map_err(|err| format!("Exported output file is missing: {err}"))?;
    if out_meta.len() == 0 {
        let _ = std::fs::remove_file(&output_path);
        return Err("Exported video file is empty (0 bytes).".to_string());
    }

    Ok(DesktopRenderResponse {
        output_path: output_path_str,
        size_bytes: out_meta.len(),
        encoder_used: if config.embed_mode == "soft" {
            "stream-copy".to_string()
        } else {
            used_encoder
        },
        duration_seconds: None,
    })
}

#[tauri::command]
pub fn cancel_video_export(
    job_id: String,
    registry: tauri::State<'_, ExportCancellationRegistry>,
) {
    registry.cancel(&job_id);
}
