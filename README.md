# Dokie Studio

A private presentation studio. Describe a topic, check the outline, and get an editable deck that exports to PowerPoint, PDF, a web page or a project file.

It runs in two ways:

| | Windows app | Hosted workspace |
|---|---|---|
| Writing model | Ollama models on your PC, or a remote provider you add | A remote provider you add |
| Storage | Your Windows user profile | Your private Vercel Blob store |
| Sign-in | None needed. The server only answers your own PC | One password that you set |
| Internet | Not needed with Ollama | Needed |

The hosted workspace runs on Vercel's servers, so it cannot use Ollama on your computer. A Dokie account is optional in both.

## Windows app

1. Install Node.js 22 or newer and [Ollama](https://ollama.com/download/windows).
2. Install at least one model, for example `ollama pull qwen2.5-coder:7b`. Any chat model works. Larger models write better, but need more memory.
3. Run `npm install`, then `npm run desktop` to try it, or `npm run dist:win` to build an installer and a portable app in `release/`.

The app starts Ollama if it is not running. Choose a model under **Settings → Writing model**. Without a model you can still use the starting structures, turn pasted text into slides, edit, present and export.

Your work is in `%APPDATA%\Deck Studio Desktop`. Removing the app does not delete it. Installers contain no decks or uploads.

## Hosted workspace

Set these in the Vercel project, then deploy:

- `APP_PASSWORD`: at least 16 characters. The workspace stays locked without it.
- `BLOB_READ_WRITE_TOKEN`: added by Vercel when you connect a **private** Blob store.
- `DOKIE_MCP_TOKEN`: optional, only for Dokie account tasks.

Vercel limits each request to 4.5 MB, so hosted uploads are limited to 3 MB each. The Windows app accepts 18 MB. Page code and the pictures in `public/assets` can be fetched without signing in. Decks, uploads and settings cannot.

Changing `APP_PASSWORD` signs everyone out and makes saved provider keys unreadable. Enter the keys again afterwards.

## Remote providers and keys

Any service with an OpenAI-compatible chat API works. Your topic and source text are sent to it. Price, limits and terms are set by the provider. Keys are never sent back to the browser:

- **Windows app:** encrypted by Windows for your user account.
- **Hosted:** encrypted with a key made from `APP_PASSWORD`, in your private store.
- **`npm start`:** kept in memory until the server stops.

## What the checks do, and do not do

When you add sources, the studio compares numbers and quotations on new slides with them. It marks figures it cannot find and only uses quotations copied word for word. It does not judge whether a source is right or a sentence is true, so read the deck before you present it.

**Check** in the editor looks for text that does not fit, overlaps, low contrast, crowding and figures without a source.

## Older decks

Decks from earlier versions open with their original text and look. The first time you change one, the original file is copied to `backups/<deck id>.v1.json` in the data folder.

## Development

- `npm start` runs the web server at `http://127.0.0.1:4321`.
- `npm test` runs every test. Tests use temporary folders and a stand-in for Vercel Blob. They need no accounts and never touch your work.
- `node scripts/contact-sheet.mjs out.html all 16:9` draws every layout on one page for review.
- `npm run metrics` measures font widths again. This needs Windows fonts.

One slide description (`public/lib/layouts.mjs`) feeds the editor, presenter, PDF, web page and PowerPoint, so they stay in step.
