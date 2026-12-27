pub mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::media::AudioCancellationRegistry::default())
        .invoke_handler(tauri::generate_handler![
            commands::media::probe_video_metadata,
            commands::media::extract_audio_from_video,
            commands::media::cancel_audio_extraction,
            commands::media::cleanup_temp_audio,
            commands::projects::save_project_file,
            commands::projects::load_project_file,
            commands::projects::list_project_files,
            commands::projects::delete_project_file,
            commands::projects::save_recovery_file,
            commands::projects::load_recovery_file,
            commands::projects::clear_recovery_file,
            commands::projects::load_backup_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
