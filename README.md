# Deck Studio

Local presentation workspace with Dokie MCP generation and a separate editable slide editor.

Launch `Start Deck Studio.cmd` on Windows, or run `start.ps1` in PowerShell. The app prefers `http://127.0.0.1:4321`, reuses an existing Deck Studio server, and selects another free port through `4335` if that port belongs to another service. It binds only to `127.0.0.1`.

## What works

- Create a presentation or visual through the `dokie` MCP endpoint.
- Save Dokie project references locally, refresh status, send refinement instructions, and open a returned Dokie project URL.
- Create/edit local slide decks, import TXT/Markdown/CSV/PDF/PPTX/DOCX text, present, and export editable PowerPoint, HTML, PDF via print, or project JSON.
- Use the editor, sample deck, outline creation and exports without a Dokie credential. Dokie MCP generation is optional; its credential stays in the Windows user environment variable `DOKIE_MCP_TOKEN` and is never sent to the browser.
- In **Models & sources**, add multiple local Ollama or OpenAI-compatible model endpoints and switch the active model. Model profiles and source lists stay in this browser; API keys stay in the browser session and server memory.
- Add as many source profiles as needed. Built-in search adapters are available for Wikipedia, OpenAlex, Crossref, arXiv and Europe PMC. Other URLs are included as references for the selected model. The app does not cap the number of source profiles; individual providers can set their own rate limits and terms.

Dokie generation and editing depend on the connected account's actual plan and credits. The MCP server does not expose a subscription lookup. Dokie-generated slides remain in Dokie; this app does not import Dokie's proprietary project format into the local editor.

The local slide editor builds on the existing Frame Studio slide engine, with Deck Studio navigation and responsive styling. The workspace UI and Dokie MCP bridge are new. Local decks are saved under `data/`; exported files can be saved under `exports/`.

## Vercel deployment

The Vercel deployment uses a private Vercel Blob store for deck data, uploaded files, and library metadata. In the Vercel project, create a **private** Blob store and connect its `BLOB_READ_WRITE_TOKEN` to Preview and Production. Add `APP_PASSWORD` as an environment variable with a passphrase of at least 16 characters. To enable Dokie MCP on Vercel, add `DOKIE_MCP_TOKEN` as an environment variable; never commit either secret.

Preview deployments are protected by Vercel Authentication. The production app also requires the workspace password. The local Windows launcher continues to use the filesystem and the `DOKIE_MCP_TOKEN` user environment variable.
