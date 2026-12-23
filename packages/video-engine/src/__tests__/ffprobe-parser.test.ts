import { describe, expect, it } from 'vitest';
import { parseFfprobeJson } from '../metadata/ffprobe-parser.js';

describe('parseFfprobeJson', () => {
  it('parses an MP4 with one audio track and full video stream metadata', () => {
    const parsed = parseFfprobeJson({
      format: {
        duration: '125.50',
        bit_rate: '2450000',
      },
      streams: [
        {
          index: 0,
          codec_type: 'video',
          codec_name: 'h264',
          width: 1920,
          height: 1080,
          avg_frame_rate: '30000/1001',
        },
        {
          index: 1,
          codec_type: 'audio',
          codec_name: 'aac',
          sample_rate: '48000',
          channels: 2,
          channel_layout: 'stereo',
          bit_rate: '192000',
          tags: { language: 'eng' },
          disposition: { default: 1 },
        },
      ],
    });

    expect(parsed.durationSeconds).toBe(125.5);
    expect(parsed.bitrateBps).toBe(2450000);
    expect(parsed.videoCodec).toBe('h264');
    expect(parsed.frameRate).toBeCloseTo(29.97, 2);
    expect(parsed.hasAudio).toBe(true);
    expect(parsed.audioTracks).toHaveLength(1);
    expect(parsed.audioTracks[0]).toMatchObject({
      index: 0,
      codec: 'aac',
      sampleRateHz: 48000,
      channels: 2,
      language: 'eng',
      isDefault: true,
    });
  });

  it('parses an MKV with multiple audio tracks and preserves language metadata', () => {
    const parsed = parseFfprobeJson({
      format: { duration: '600' },
      streams: [
        {
          index: 0,
          codec_type: 'video',
          codec_name: 'hevc',
          width: 3840,
          height: 2160,
          avg_frame_rate: '24/1',
        },
        {
          index: 1,
          codec_type: 'audio',
          codec_name: 'opus',
          sample_rate: '48000',
          channels: 2,
          tags: { language: 'jpn', title: 'Japanese Original' },
          disposition: { default: 1 },
        },
        {
          index: 2,
          codec_type: 'audio',
          codec_name: 'ac3',
          sample_rate: '48000',
          channels: 6,
          tags: { language: 'eng', title: 'English Dub' },
          disposition: { default: 0 },
        },
      ],
    });

    expect(parsed.hasAudio).toBe(true);
    expect(parsed.audioTracks).toHaveLength(2);
    expect(parsed.audioTracks[0]?.language).toBe('jpn');
    expect(parsed.audioTracks[1]?.language).toBe('eng');
    expect(parsed.audioTracks[1]?.channels).toBe(6);
  });

  it('handles video without audio streams', () => {
    const parsed = parseFfprobeJson({
      format: { duration: '10' },
      streams: [
        {
          index: 0,
          codec_type: 'video',
          codec_name: 'vp9',
          width: 1280,
          height: 720,
          avg_frame_rate: '60/1',
        },
      ],
    });

    expect(parsed.hasAudio).toBe(false);
    expect(parsed.audioTracks).toEqual([]);
  });
});
