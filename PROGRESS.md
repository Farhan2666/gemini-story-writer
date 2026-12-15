# FICTIFY checkpoint — Batch 3
Date: 2026-12-15 (Asia/Jakarta)
Branch feat/local-first-studio. Production remains a936d0764b8ace5831dcf3ffc510d8803599b150 until verified merge.
Base batch 2: ffa736130b5a6b54561f9bb94b286d1ed1d459af. CI run 49447617923: npm ci and TypeScript/Vite build PASS; Playwright Chromium setup FAIL because ubuntu-latest resolved to unsupported ubuntu-26.04. Browser tests were skipped.
Batch 3 candidate:
- Pin runner Ubuntu 24.04; retain pinned Playwright. Extend smoke test with literal find/replace, ZIP checks for EPUB/DOCX, and offline reload.
- Story Bible stored in IndexedDB and backed up per workspace; writing brief, genre, reader, language, POV/tense, approximate target length, user style examples and custom rules, manually tracked narrative promises/payoffs.
- Character profiles include personality, motivation, weakness, speech, secrets, character arc. Author controls remain editable.
- Relevance-ranked local story memory includes recent and matching older chapters under a budget; no vector server or model training. Used by chapter generation, AI copilot and chat. Excludes later chapters from writer's context. Editing summarized chapters invalidates stale summaries.
- Outline preview before creation; edit existing outline and arc/volume labels without replacing manuscript.
- Selected-text AI revision, before/after preview, full-project recovery snapshot before applying, chapter-bound preview, reset undo history between chapters.
- Literal search/replace across chapters, backup before replacement; does not match across separate formatted text nodes.
- Local native EPUB3 and DOCX package generation (basic prose formatting, no advanced typesetting, needs reader validation).
- Build-generated service worker caches versioned static app assets, not external AI requests; web manifest, offline indicator, no remote font dependency. Installation browser-dependent and first online visit required.
- Refined editor surface and mobile navigation; removed obsolete cloud claims in page metadata.
Verification pending new CI. No live provider or reader compatibility verified. No merge before build and browser regression pass.
Constraints: local browser data can be cleared; external AI/cover requests need internet. No backend, signup, or shared API key. Legacy files retained. 
