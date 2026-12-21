# Subly Architecture Overview

- `apps/web`: React + Vite + Tailwind CSS + shadcn/ui frontend.
- `apps/desktop`: Tauri 2 desktop shell with native Rust/FFmpeg commands.
- `apps/api`: Minimal Fastify REST API for external AI transcription/translation brokering (never receives original video files; no centralized user database).
- `packages/shared`: Canonical Zod schemas, shared types, error models, constants, and events.
- `packages/ui`: Shared dark-mode `shadcn/ui` primitives and theme tokens.
- `packages/video-engine`: Platform-agnostic video import/validation interfaces plus isolated browser and desktop adapters.
- `packages/subtitle-core`: Framework-agnostic SRT, VTT, and ASS subtitle models, parsers, and timing utilities.
- `packages/ai-engine`: Provider-independent transcription and translation interfaces.
- `packages/project-manager`: Local-first project persistence, autosave, and recovery models.
- `packages/export-engine`: Subtitle and local embedded-video export orchestration.
