pub mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::media::AudioCancellationRegistry::default())
        .manage(commands::export::ExportCancellationRegistry::default())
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
<<<<<<< HEAD
            commands::export::detect_video_encoders,
            commands::export::check_disk_space,
            commands::export::render_video_with_subtitles,
            commands::export::cancel_video_export
=======
            commands::subtitles::save_subtitle_file,
            commands::subtitles::read_subtitle_file
>>>>>>> 90de4d3 (PROFESSIONAL SUBTITLE IMPORT AND EXPORT ENGINE)
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
