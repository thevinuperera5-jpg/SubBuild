# AGENTS.md — Subly Engineering & Agent Guidelines

This document is the permanent development instruction set for all AI coding agents working on **Subly**, a privacy-focused, local-first AI subtitle creator and translator application.

> **Repository Note:** As of initial creation, the repository contains only `README.md` and `.git`. As the `pnpm` monorepo is scaffolded, always inspect the actual workspace layout first and follow the established directory, package, and configuration structure.

---

## 1. Project Overview & Target Architecture

Subly runs on both **web browsers** and **desktop computers** from a shared codebase:

- **Monorepo:** `pnpm` workspace (`apps/*`, `packages/*`).
- **Frontend / UI:** React, TypeScript (strict mode), Vite, Tailwind CSS, `shadcn/ui`.
- **Desktop Shell:** Tauri 2.
- **Media Processing:**
  - Browser: `FFmpeg.wasm` running inside Web Workers.
  - Desktop: Native FFmpeg (via Tauri sidecar or native binary integration).
- **Subtitle Formats:** SRT, VTT, and ASS (preserving format-specific metadata and styling where applicable).
- **Local Storage:** IndexedDB and OPFS in the browser; native filesystem on desktop.
- **AI Processing:** External speech-to-text (STT) and translation APIs using user-provided credentials or explicitly selected providers—with **no centralized user database**.

---

## 2. Core Engineering Rules

All agents MUST follow these rules without exception:

### Architecture & Code Organization
1. **Follow the existing monorepo architecture.** Place shared domain logic in shared packages and platform-specific code in the appropriate web or desktop targets. Do not invent parallel structures.
2. **Use TypeScript strict mode.** Ensure `"strict": true` (and compatible strict compiler flags) are respected across all packages and apps.
3. **Avoid using `any` unless absolutely necessary.** Prefer `unknown`, proper generics, discriminated unions, or inferred types. If `any` is unavoidable, isolate it and document why.
4. **Use reusable components and modular services.** Keep modules focused, single-purpose, and composable.
5. **Keep business logic outside React UI components.** Components should handle presentation and UI state only; place domain logic, parsing, storage, media pipelines, and API orchestration in dedicated services/packages.
6. **Keep browser and desktop implementations separate.** Isolate `FFmpeg.wasm`/OPFS/IndexedDB code from Tauri 2/native FFmpeg/native filesystem code behind clean platform adapters.
7. **Reuse shared interfaces and data models.** Define canonical subtitle, media, storage, and AI provider interfaces once in shared packages and implement against them.
8. **Use Zod for runtime validation.** Validate external API responses, imported files, persisted local state, IPC payloads, and configuration schemas with Zod.
9. **Follow existing Tailwind CSS and `shadcn/ui` conventions.** Use the project's design tokens, utility patterns, and `shadcn/ui` primitives rather than ad-hoc styling systems.

### Privacy, Security & Data Integrity
10. **Never introduce a centralized user database.** All projects, media references, subtitles, and user settings remain local-first.
11. **Never upload original video files.** Video files must remain on the user's device (OPFS/IndexedDB or native filesystem) at all times.
12. **Extract audio locally before external AI processing.** Only extracted audio (and only when explicitly triggered by the user for a selected AI provider) may leave the device.
13. **Never expose shared API secrets in frontend or desktop bundles.** Do not embed hardcoded API keys, service secrets, or private tokens in client code, environment defaults, or Tauri bundles.
14. **Never log private audio or subtitle contents.** Do not write raw audio buffers, transcripts, translated text, or user media filenames/paths containing sensitive content to console logs, telemetry, or debug output.
15. **Never overwrite user data.** Use non-destructive writes, atomic/safe save patterns, backups or versioned project state where appropriate, and explicit confirmation before destructive actions.

### Performance, Reliability & UX
16. **Handle loading, errors, cancellation, and recovery.** Every async pipeline (file import, FFmpeg extraction, AI transcription/translation, export) must surface progress/loading states, structured errors, `AbortSignal`/cancellation support, and safe recovery paths.
17. **Use Web Workers for heavy browser processing.** Run `FFmpeg.wasm`, large subtitle parsing/serialization, and CPU-intensive tasks off the main UI thread.
18. **Use native FFmpeg for desktop processing.** Never fall back to `FFmpeg.wasm` in the Tauri desktop runtime when native FFmpeg is the target architecture.

### Testing, Dependencies & Change Discipline
19. **Write unit tests for business logic.** Cover subtitle parsers/serializers (SRT, VTT, ASS), Zod schemas, chunking/alignment logic, and service modules.
20. **Write integration tests for important workflows.** Cover end-to-end pipelines such as local audio extraction, AI provider orchestration (mocked at the network boundary), storage round-trips, and subtitle export.
21. **Do not silently remove existing features.** If a change affects existing behavior, surface it explicitly and get approval before removing or altering capabilities.
22. **Do not install dependencies without explaining why.** Before adding any npm package, Rust crate, or system dependency, state its purpose, bundle/security impact, and why existing dependencies are insufficient.
23. **Keep documentation updated.** Update relevant READMEs, inline docstrings, and architecture docs when behavior, interfaces, or setup steps change.
24. **Run appropriate tests and build checks after changes.** Verify affected packages and apps pass tests, type checking, and builds after your final edit.
25. **Never claim a feature is complete without verifying it.** Only report checks, tests, and builds as passing when you have directly run them after your final edit and observed them pass.

---

## 3. Mandatory Development Workflow

For **every** feature or bugfix, follow this sequence:

1. **Inspect relevant existing code.** Read the affected packages, shared interfaces, configs, and tests before proposing changes.
2. **Explain the implementation plan.** Outline the approach, trade-offs, and any new dependencies (if needed) before editing.
3. **Identify affected files.** List the exact files and packages to be created or modified.
4. **Implement the smallest complete change.** Keep changes scoped; **do not modify unrelated features**.
5. **Add or update tests.** Write unit and/or integration tests covering the new or modified behavior.
6. **Run tests.** Execute the relevant unit and integration test suites.
7. **Run type checking.** Run `tsc` / workspace typecheck across affected packages.
8. **Run appropriate builds.** Build the affected web/desktop targets or packages to verify bundling and compilation.
9. **Review security and architecture.** Confirm privacy boundaries (no video upload, no leaked secrets, no private content logging), strict TypeScript compliance, and clean browser/desktop separation.
10. **Report modified files and results.** Summarize every changed file and report the exact commands run and their observed outcomes.
