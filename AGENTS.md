# FICTIFY engineering contract
- Local-first browser writing tool. No mandatory account, server database, or shared AI key. AI providers receive only context required for a user-requested operation; disclose this.
- Preserve existing manuscripts, TipTap editing, provider selection, character/world tools, cover generator, notes and export. Keep backwards compatibility for .fictify files. Never silently discard local data.
- IndexedDB is the intended manuscript store; localStorage/sessionStorage are compatibility journals and lightweight settings. Separate novel workspaces and revisions.
- Changes go to a feature branch, build and test before merging into main. Do not deploy unverified candidates.
- On continuation read PROGRESS.md and NEXT_TASK.md, then relevant files only. Update checkpoints in the same meaningful commit.
