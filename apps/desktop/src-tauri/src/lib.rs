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
            commands::projects::load_backup_file,
            commands::subtitles::save_subtitle_file,
            commands::subtitles::read_subtitle_file,
            commands::settings::save_app_settings,
            commands::settings::load_app_settings,
            commands::settings::get_storage_usage,
            commands::settings::clear_temp_files,
            commands::settings::store_api_credential,
            commands::settings::get_api_credential,
            commands::settings::delete_api_credential,
            commands::settings::clear_all_api_credentials,
            commands::settings::list_api_credential_ids
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
