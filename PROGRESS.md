# FICTIFY checkpoint — Batch 4
Date: 2026-12-15 (Asia/Jakarta)
Branch feat/local-first-studio. Production remains a936d0764b8ace5831dcf3ffc510d8803599b150 until verified merge.
Base: 12cec3245ab55ed263695cbb511e076385a27649. Batch 3 CI run 49451406113: build and Chromium installation passed. Browser smoke passed autosave/reload, timeline/backup, isolated projects, find/replace, EPUB/DOCX ZIP validation, offline reload and concurrent-tab protection. Last mobile drawer library click failed (bottom nav stacking/visibility suspected).
User decision: prioritize professional narrative quality, local-only, BYOK, major batch commits.
Batch 4 candidate:
- Narrative Engine V2 Fast/Balanced/Professional modes. Author brief, causal scene planning in Professional, complete chapter drafting, local word-count/repetition/markup/end checks, eight weighted AI rubric scores and evidence-validated findings, optional editorial revision and second critic. Keep original if review criteria regress; report failures rather than fabricate scores. Scores are subjective, not publishing certification.
- Opening placeholder now generates its own draft instead of skipping first chapter. Pending draft stored in NovelMeta/IndexedDB and backups, separate from manuscript. Author explicitly approves; source fingerprint binds workspace, original manuscript, outline, bible, characters and world. Stale draft rejected. Approved chapter and extracted memory committed atomically; provider or memory failure leaves pending draft.
- Source-bound chapter memory with SHA-256 of prose and exact evidence quotations, fact types for location/health/inventory/relationships/knowledge/mysteries/rules/events/motivation. Replay prior evidence to derive lore instead of resetting to last chapter. Cache valid chapters; checkpoint up to eight missing records per operation. Editing/deleting invalidates affected records and quality; old facts are retrieved by relevance. AI extraction remains imperfect; exact quotation validates existence, not interpretation. All stored locally.
- Provider timeout covers body, abort signals, explicit output token budget, reject non-normal finish reasons and truncation. No automatic provider fallback. Mock tests cover cancel, truncated output, draft persistence and approval, stale draft, replay and three modes.
- Stricter outline validation, arc label, language instructions; copilot uses source-backed evidence when available. Mobile drawer z-index, bottom nav and pointer-event fix. Additional backup import shape guards.
- Benchmark fixtures (mystery, fantasy, romance, psychological horror), 10 chapters each; NOT executed with live AI. Human blind review and baseline comparison still required.
Verification pending latest workflow. No live model test or publication guarantee. Keep main unchanged until green checks and risk review.
Known limitations: memory extraction and scoring are model-dependent; token budgets and model compatibility vary; no semantic embeddings server; local repetition checks are heuristic; long historical rebuild requires extra calls; missing outline chapters block continuation until repaired. Browser storage is not permanent backup. No cloud accounts.


## Batch 4 release fixes
Vercel preview dpl_8KDPKhHzHYv4gbSKVTNMDTK24Hgc and CI 49454272904 failed on TS2322: an optional chapter memory record was assigned without a narrowing guard. Fixed explicit non-null check; normalize HTML entity serialization for chapter source fingerprints and generated HTML; correct mobile library accessible names and test selectors; prevent narrative tests running if build/browser installation failed. Added reload of approved chapter with quoted dialogue to narrative regression. No production change or passing result claimed until deployment/CI verified.


## Batch 4 release verified and direct continuation follow-up
Commit 30d6d95dee40c1b84f91749a00980d071642f38d: preview and production READY. CI 49454807211 passed all 12 scenarios, including mobile and Narrative Engine V2 mock-provider tests. Main fast-forwarded to 30d6d95dee40c1b84f91749a00980d071642f38d.
User feedback: outline/draft-only flow hides the common action of extending the current chapter; preserve both workflows. New always-visible bottom editor continuation dock (mobile/desktop), append directly by default without a new chapter or outline, choose 150/300/600/1000 additional words, optional direction and preview. Backup before append, original HTML and active chapter guard, abort, exact echo/repeated-paragraph rejection, provider truncation protection, canonical context from existing earlier chapters; autosave invalidates only the affected chapter's evidence/quality. Existing outline/draft and AI assistant retained; direct Auto Novel shortcut opens the existing outline workflow, not unattended multi-chapter generation. Added mock regressions for repeated direct continuation, optional preview, reload, cancel, truncation, extension of an outlined chapter and memory invalidation. Release candidate pending new CI/Vercel checks; do not claim live until production READY.

## Author-first hotfix candidate
Base main 4815696c5d367f39bee2b304fc4a395d6e6c87b6. User requests automatic chapter title and unrestricted approval. Approval commits locally without AI memory or score gates, keeps existing prose; memory best effort before subsequent chapter. Explicit title action in editor. CI and production pending. No database changes.

## Auto Novel chapter materialization hotfix
Every generated outline title becomes a real chapter node in IndexedDB immediately by default, with optional outline preview. Old outlines repaired on load; outline updates reuse existing IDs and preserve prose, surplus chapters detached rather than deleted. Selected empty chapter can be generated without duplicate node; progress counts written chapters rather than placeholders. Added mock-provider regression for five generated titles and preservation of prior prose. Build/browser checks pending; production not verified.

## Token-budget hotfix
Previous release f6e0059 passed CI 49567190271 and Vercel production READY. Screenshot shows OpenRouter 402 (default 16384 tokens, affordable 14365) for five chapters. Explicit compact outline budget 1950 tokens for five chapters, default compatible provider budget 4096, single retry only for explicit affordable-token 402 with 10% safety margin. Existing editor, manuscript and outline materialization unchanged. Mock OpenRouter regression added; actual provider credit and deployment not yet verified.

## Restore classic writing workflow
User requests original direct writing behaviour. Baseline a936d07 examined; preserve current IndexedDB schemas, backup, materialized outline titles and OpenRouter token fix (a24a463 CI 49571713084 passed). Default Fast, no preview, one writer request using existing local context. Write into selected empty chapter and commit atomically; no AI reviewer or memory extraction in default mode. Optional advanced modes and preview remain under details; previously staged drafts retained. Added one-request direct-write regression and retained optional preview regressions. Pending build/browser/production verification.


## CI dependency isolation
Classic-writing candidate 515da8c: Vercel preview READY; TypeScript/Vite build passed. GitHub run 49574123976 failed before browser tests: installing Playwright in app root triggered npm re-resolution and ETARGET for @babel/helpers@^7.29.20. Isolate the pinned Playwright installation in runner temp, preserving the successful app lockfile installation. Token hotfix a24a463 confirmed Vercel production READY. No production promotion of classic workflow until browser verification.


## Read-aloud restoration
User requests the old voice reading feature to work again. Old and current App used one full-chapter SpeechSynthesisUtterance, hardcoded id-ID, no error handler, no navigation cleanup. Replace only that control with short sequential chunks, available voice selection (Indonesian preferred), speed, play/stop, error and silent-start handling, and cancellation on chapter/view change. Uses browser/device speech engine; no AI API credit. Added mock browser checks for all text, chunk limits, language preference, stop/error recovery, unchanged manuscript. Classic-writing branch remains pending CI; real device audio not verified. Streaming proposal not implemented in this batch.


## CI syntax repair
Read-aloud candidate 9dfa8d5: Vercel preview READY. GitHub Actions runs 49575597009 and 49578298803 failed before starting any job. Found malformed YAML in Chromium run command (quoted scalar followed by trailing arguments); changed to a block scalar. App code unchanged; verify full browser tests before release.


## Restore persistent BYOK settings
User explicitly requests API key persist after refresh/browser restart. Root cause: APISettings.handleSave stored key only in sessionStorage and removed localStorage. Default restore localStorage persistence, with clearly labeled optional session-only mode and plaintext local storage warning for shared devices. Save clears conflicting session copy; reset removes both stores and preference. Existing session-only keys are not silently migrated: open settings and Save once. No provider or manuscript schema changes. Added mock browser regression for refresh/session loss, opt-out and reset. Earlier classic-writing/voice candidate still needs browser CI; not yet production verified.
