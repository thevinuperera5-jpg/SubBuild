use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

#[derive(Default)]
pub struct AudioCancellationRegistry {
    cancelled_jobs: Mutex<HashSet<String>>,
}

impl AudioCancellationRegistry {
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
pub struct AudioTrackInfo {
    pub index: usize,
    pub stream_index: Option<u64>,
    pub codec: Option<String>,
    pub sample_rate_hz: Option<u64>,
    pub channels: Option<u64>,
    pub channel_layout: Option<String>,
    pub language: Option<String>,
    pub title: Option<String>,
    pub bitrate_bps: Option<u64>,
    pub is_default: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopProbeResult {
    pub name: String,
    pub size_bytes: u64,
    pub mime_type: String,
    pub duration_seconds: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub frame_rate: Option<f64>,
    pub video_codec: Option<String>,
    pub bitrate_bps: Option<u64>,
    pub has_audio: Option<bool>,
    pub audio_tracks: Vec<AudioTrackInfo>,
    pub codec_supported: bool,
    pub codec_warning: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopAudioExtractionOptions {
    pub format: String,
    pub sample_rate_hz: u32,
    pub channels: String,
    pub track_index: usize,
    pub bitrate_kbps: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopAudioExtractionResponse {
    pub file_path: String,
    pub size_bytes: u64,
    pub duration_seconds: Option<f64>,
}

fn subly_temp_audio_dir() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("subly-audio");
    std::fs::create_dir_all(&dir)
        .map_err(|err| format!("Failed to prepare temporary audio directory: {err}"))?;
    Ok(dir)
}

fn parse_frame_rate(ratio: Option<&str>) -> Option<f64> {
    let raw = ratio?.trim();
    if raw.is_empty() || raw == "0/0" {
        return None;
    }
    if let Some((num_s, den_s)) = raw.split_once('/') {
        let num = num_s.parse::<f64>().ok()?;
        let den = den_s.parse::<f64>().ok()?;
        if num > 0.0 && den > 0.0 {
            return Some((num / den * 1000.0).round() / 1000.0);
        }
        return None;
    }
    let val = raw.parse::<f64>().ok()?;
    if val > 0.0 {
        Some((val * 1000.0).round() / 1000.0)
    } else {
        None
    }
}

#[tauri::command]
pub fn probe_video_metadata(file_path: String) -> Result<DesktopProbeResult, String> {
    let path = Path::new(&file_path);
    let metadata = std::fs::metadata(path)
        .map_err(|err| format!("Unable to inspect local video file: {err}"))?;

    if !metadata.is_file() {
        return Err("Selected path is not a regular file.".to_string());
    }

    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("video")
        .to_string();

    let size_bytes = metadata.len();
    if size_bytes == 0 {
        return Err("Video file is empty (0 bytes).".to_string());
    }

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

            let bitrate_bps = parsed["format"]["bit_rate"]
                .as_str()
                .and_then(|s| s.parse::<u64>().ok());

            let streams = parsed["streams"].as_array();
            let video_stream = streams
                .and_then(|list| list.iter().find(|s| s["codec_type"] == "video"));

            let width = video_stream
                .and_then(|s| s["width"].as_u64())
                .and_then(|w| u32::try_from(w).ok());
            let height = video_stream
                .and_then(|s| s["height"].as_u64())
                .and_then(|h| u32::try_from(h).ok());
            let frame_rate = video_stream.and_then(|s| {
                parse_frame_rate(s["avg_frame_rate"].as_str())
                    .or_else(|| parse_frame_rate(s["r_frame_rate"].as_str()))
            });
            let video_codec = video_stream
                .and_then(|s| s["codec_name"].as_str())
                .map(ToString::to_string);

            let audio_tracks: Vec<AudioTrackInfo> = streams
                .map(|list| {
                    list.iter()
                        .filter(|s| s["codec_type"] == "audio")
                        .enumerate()
                        .map(|(idx, s)| AudioTrackInfo {
                            index: idx,
                            stream_index: s["index"].as_u64(),
                            codec: s["codec_name"].as_str().map(ToString::to_string),
                            sample_rate_hz: s["sample_rate"]
                                .as_str()
                                .and_then(|v| v.parse::<u64>().ok()),
                            channels: s["channels"].as_u64(),
                            channel_layout: s["channel_layout"]
                                .as_str()
                                .map(ToString::to_string),
                            language: s["tags"]["language"]
                                .as_str()
                                .or_else(|| s["tags"]["LANGUAGE"].as_str())
                                .map(ToString::to_string),
                            title: s["tags"]["title"].as_str().map(ToString::to_string),
                            bitrate_bps: s["bit_rate"]
                                .as_str()
                                .and_then(|v| v.parse::<u64>().ok()),
                            is_default: s["disposition"]["default"].as_i64() == Some(1)
                                || idx == 0,
                        })
                        .collect()
                })
                .unwrap_or_default();

            let has_audio = Some(!audio_tracks.is_empty());

            Ok(DesktopProbeResult {
                name,
                size_bytes,
                mime_type: String::new(),
                duration_seconds,
                width,
                height,
                frame_rate,
                video_codec,
                bitrate_bps,
                has_audio,
                audio_tracks,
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
            frame_rate: None,
            video_codec: None,
            bitrate_bps: None,
            has_audio: None,
            audio_tracks: Vec::new(),
            codec_supported: false,
            codec_warning: Some(
                "Native ffprobe was not available; codec compatibility could not be verified."
                    .to_string(),
            ),
        }),
    }
}

#[tauri::command]
pub fn extract_audio_from_video(
    job_id: String,
    file_path: String,
    options: DesktopAudioExtractionOptions,
    output_file_name: String,
    registry: tauri::State<'_, AudioCancellationRegistry>,
) -> Result<DesktopAudioExtractionResponse, String> {
    let input_path = Path::new(&file_path);
    let input_meta = std::fs::metadata(input_path)
        .map_err(|err| format!("Unable to read local video file: {err}"))?;
    if !input_meta.is_file() || input_meta.len() == 0 {
        return Err("Invalid or empty video file.".to_string());
    }

    let safe_name = Path::new(&output_file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid output file name.".to_string())?;
    let temp_dir = subly_temp_audio_dir()?;
    let output_path = temp_dir.join(format!("{job_id}-{safe_name}"));

    let channel_str = match options.channels.as_str() {
        "mono" => "1",
        "stereo" => "2",
        _ => return Err("Unsupported channel configuration.".to_string()),
    };
    let sample_rate_str = options.sample_rate_hz.to_string();
    let track_map = format!("0:a:{}", options.track_index);
    let bitrate_str = format!("{}k", options.bitrate_kbps.unwrap_or(192));

    let mut args = vec![
        "-y".to_string(),
        "-i".to_string(),
        file_path,
        "-vn".to_string(),
        "-map".to_string(),
        track_map,
        "-ar".to_string(),
        sample_rate_str,
        "-ac".to_string(),
        channel_str.to_string(),
    ];

    match options.format.as_str() {
        "wav" => {
            args.push("-c:a".to_string());
            args.push("pcm_s16le".to_string());
        }
        "mp3" => {
            args.push("-c:a".to_string());
            args.push("libmp3lame".to_string());
            args.push("-b:a".to_string());
            args.push(bitrate_str);
        }
        "m4a" => {
            args.push("-c:a".to_string());
            args.push("aac".to_string());
            args.push("-b:a".to_string());
            args.push(bitrate_str);
        }
        "flac" => {
            args.push("-c:a".to_string());
            args.push("flac".to_string());
        }
        _ => return Err("Unsupported audio output format.".to_string()),
    }

    let output_path_str = output_path
        .to_str()
        .ok_or_else(|| "Invalid temporary output path.".to_string())?
        .to_string();
    args.push(output_path_str.clone());

    let mut child = Command::new("ffmpeg")
        .args(&args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|err| format!("Failed to start native ffmpeg: {err}"))?;

    loop {
        if registry.is_cancelled(&job_id) {
            let _ = child.kill();
            let _ = child.wait();
            let _ = std::fs::remove_file(&output_path);
            registry.clear(&job_id);
            return Err("Audio extraction was cancelled.".to_string());
        }

        match child.try_wait() {
            Ok(Some(status)) => {
                registry.clear(&job_id);
                if !status.success() {
                    let _ = std::fs::remove_file(&output_path);
                    return Err(format!("Native ffmpeg exited with status {status}."));
                }
                break;
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(err) => {
                let _ = child.kill();
                let _ = std::fs::remove_file(&output_path);
                registry.clear(&job_id);
                return Err(format!("Failed while waiting for ffmpeg: {err}"));
            }
        }
    }

    let out_meta = std::fs::metadata(&output_path)
        .map_err(|err| format!("Extracted audio output missing: {err}"))?;

    Ok(DesktopAudioExtractionResponse {
        file_path: output_path_str,
        size_bytes: out_meta.len(),
        duration_seconds: None,
    })
}

#[tauri::command]
pub fn cancel_audio_extraction(
    job_id: String,
    registry: tauri::State<'_, AudioCancellationRegistry>,
) {
    registry.cancel(&job_id);
}

#[tauri::command]
pub fn cleanup_temp_audio(file_path: String) -> Result<(), String> {
    let temp_dir = subly_temp_audio_dir()?
        .canonicalize()
        .map_err(|err| format!("Unable to resolve temp directory: {err}"))?;
    let target = Path::new(&file_path);
    if !target.exists() {
        return Ok(());
    }
    let canonical_target = target
        .canonicalize()
        .map_err(|err| format!("Unable to resolve audio file path: {err}"))?;
    if !canonical_target.starts_with(&temp_dir) {
        return Err("Refusing to delete file outside Subly temp audio directory.".to_string());
    }
    std::fs::remove_file(canonical_target)
        .map_err(|err| format!("Failed to clean up temporary audio file: {err}"))
}
