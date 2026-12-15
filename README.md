# FICTIFY
Local-first AI novel writing studio. Write without a FICTIFY account or server database. Manuscripts, characters, worldbuilding, notes and local backups live in your browser's IndexedDB. Small settings and compatibility data may use Web Storage.

## Features
- TipTap rich text editor, chapters and folders, AI outliner, character manager, mind map, worldbuilding, notes, cover generator, AI chat.
- Candidate local-first branch adds novel library, revision snapshots, import/export and draft recovery.
- Bring your own AI key: Gemini, OpenAI, DeepSeek, Groq, OpenRouter. Requests send relevant text to the selected provider; local storage is not the same as fully offline AI. Cover generation also uses an external provider.
- Back up .fictify files regularly: clearing browser data, private mode, different origins, or changing browsers/devices can make local projects unavailable.

## Development
Node.js 22.12+ recommended.
```bash
git clone https://github.com/Farhan2666/gemini-story-writer.git
cd gemini-story-writer
npm ci
npm run dev
npm run build
```
Configure an API key in the app. Never embed a shared secret in a VITE_* environment variable. See PROGRESS.md and NEXT_TASK.md for the current candidate's verification state.
