import type { SubtitleTrack } from '@subly/subtitle-core';

export interface VttExportSettings {
  includeCueIdentifiers?: boolean;
  includeCueSettings?: boolean;
}

export function formatVttTimestamp(ms: number): string {
  const safe = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : 0;
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1_000);
  const millis = safe % 1_000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function serializeVtt(
  track: SubtitleTrack,
  settings: VttExportSettings = {}
): string {
  if (track.cues.length === 0) {
    return 'WEBVTT\n\n';
  }

  const includeCueIdentifiers = settings.includeCueIdentifiers ?? true;
  const includeCueSettings = settings.includeCueSettings ?? true;

  const alignSetting =
    includeCueSettings && track.styling.horizontalAlign !== 'center'
      ? ` align:${track.styling.horizontalAlign}`
      : '';
  const lineSetting =
    includeCueSettings && track.styling.position === 'top'
      ? ' line:8%'
      : includeCueSettings && track.styling.position === 'middle'
        ? ' line:50%'
        : '';

  const blocks = track.cues.map((cue, index) => {
    const start = formatVttTimestamp(cue.startMs);
    const end = formatVttTimestamp(cue.endMs);
    let text = cue.text;
    if (cue.formatting?.bold) text = `<b>${text}</b>`;
    if (cue.formatting?.italic) text = `<i>${text}</i>`;
    if (cue.formatting?.underline) text = `<u>${text}</u>`;

    const timingLine = `${start} --> ${end}${alignSetting}${lineSetting}`;
    return includeCueIdentifiers
      ? `${index + 1}\n${timingLine}\n${text}`
      : `${timingLine}\n${text}`;
  });

  return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}
