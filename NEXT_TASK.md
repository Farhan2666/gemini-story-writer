# Next tasks
1. Inspect Batch 4 CI (build, mobile/browser regressions, mock narrative tests). Fix concrete failures as one quality follow-up, not one push per isolated bug.
2. Run live-provider benchmark with user-owned key across four genres, compare Batch 3 vs Batch 4 at same model/settings, and collect human blind review. Do not treat self-scored AI as publishability proof. Verify long novels (50-100+ chapters), omitted or contradictory extracted facts and quote validation.
3. Test provider-specific token parameters, generation timeout/cancel, quota failures, old-project migration, draft rejection on workspace/outline changes, EPUB/DOCX readers. No secrets in GitHub.
4. When checks pass, review and merge to main; verify deployment, keep rollback SHA.
5. Next batch: chapter-specific revision diff, actual scene hierarchy and manual ordering, narrative alternatives, chapter queue with approval, richer canon editor and memory review, analytics, provider/model compatibility and accessibility.
