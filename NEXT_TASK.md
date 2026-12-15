# Next tasks
1. Verify CI build of feat/local-first-studio; fix any type/build errors before merge.
2. Browser regression: existing project migration (old localStorage/IndexedDB), first launch, edit/reload, switch projects, import legacy .fictify, restore, cover, chat, AI preview, chapter generation failures. Test small/mobile widths.
3. Confirm migration preserves all text and local versions; test data quota failure and multi-tab behavior. Ensure AI output never applies to a different chapter/project.
4. Unify remaining mirrored stores, add robust tests, implement timeline/continuity and publication exports in separate validated changes.
5. Merge only after verified, retain rollback commit. No Supabase/cloud auth required.
