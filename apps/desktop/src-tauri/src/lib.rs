pub mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::media::AudioCancellationRegistry::default())
        .invoke_handler(tauri::generate_handler![
            commands::media::probe_video_metadata,
            commands::media::extract_audio_from_video,
            commands::media::cancel_audio_extraction,
            commands::media::cleanup_temp_audio
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
