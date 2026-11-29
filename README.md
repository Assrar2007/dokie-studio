# Deck Studio Desktop

[**Open the Deck Studio setup page →**](https://dokie-studio-gamma.vercel.app/)

The Vercel link above is a static setup page; the slide editor itself runs as a private Windows desktop app. It runs in its own desktop window, stores decks on this PC, and generates presentations with local Ollama models. It does not require a Dokie account, token, MCP server, or paid model API.

## Build the Windows app

1. Install Node.js 22 or newer and Ollama on the development computer.
2. Make sure Ollama has the models you want. This setup recognizes every model returned by `ollama list`; the current machine has `qwen2.5-coder:7b` and `phi4-mini:latest`.
3. From this folder run `npm install` and `npm run dist:win`.
4. Open `release/Deck Studio Setup 0.2.0.exe` to install, or run the portable `release/Deck Studio 0.2.0.exe` directly.

The installed app starts Ollama when it is not already running, then opens Deck Studio in a native Windows window. Select the model in Settings. Qwen 2.5 Coder 7B is selected by default when available; Phi-4 Mini is also available.

## Local storage

Decks, uploads, and exports are kept under Deck Studio's per-user app data folder in Windows AppData. Removing the app does not delete that data folder.

## Development

- `npm start` runs the local web server for development.
- `npm run desktop` runs the desktop shell.
- `npm run dist:win` produces the Windows installer and portable executable in `release/`.

The desktop build binds its service to `127.0.0.1` only. Ollama is accessed through its local API at `127.0.0.1:11434`.
