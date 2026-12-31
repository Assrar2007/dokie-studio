# Dokie Studio

A private presentation studio. Describe a topic, check the outline, and get an editable deck that exports to PowerPoint, PDF, a web page or a project file.

It runs in two ways:

| | Windows app | Hosted workspace |
|---|---|---|
| Writing model | Ollama models on your PC, or a remote provider you add | A remote provider you add |
| Storage | Your Windows user profile | Your private Vercel Blob store, one workspace per account |
| Sign-in | None needed. The server only answers your own PC | Each visitor creates an account (email and password, or Google) |
| Internet | Not needed with Ollama | Needed |

The hosted workspace runs on Vercel's servers, so it cannot use Ollama on your computer. A Dokie account is optional in both.

## Windows app

1. Install Node.js 22 or newer and [Ollama](https://ollama.com/download/windows).
2. Install at least one model, for example `ollama pull qwen2.5-coder:7b`. Any chat model works. Larger models write better, but need more memory.
3. Run `npm install`, then `npm run desktop` to try it, or `npm run dist:win` to build an installer and a portable app in `release/`.

The app starts Ollama if it is not running. Choose a model under **Settings → Writing model**. Without a model you can still use the starting structures, turn pasted text into slides, edit, present and export.

Your work is in `%APPDATA%\Deck Studio Desktop`. Removing the app does not delete it. Installers contain no decks or uploads.

## Hosted workspace

Anyone can open the site, create an account and get their own workspace. Each person's decks, uploads and settings are kept apart. Nobody can see anyone else's work.

Set these in the Vercel project, then deploy:

- `AUTH_SECRET`: a random value of at least 32 characters. Accounts stay switched off without it. Make one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. It signs the sign-in cookies and protects saved provider keys. Keep it secret, and never type it into the site. Changing it signs everyone out and makes every saved provider key unreadable.
- `BLOB_READ_WRITE_TOKEN`: added by Vercel when you connect a **private** Blob store. Accounts are stored there too.
- `OWNER_EMAIL`: your email address. This account keeps the workspace from before accounts existed, and is the only one that can use the Dokie account features.
- `OWNER_CODE`: a password of at least 12 characters that only you know, used once to claim the owner account (see below). It is a different value from `AUTH_SECRET`.
- `SIGNUPS_OPEN`: optional. Set it to `false` to stop new accounts (people who already have one can still sign in).
- `DOKIE_MCP_TOKEN`: optional, only for Dokie account tasks. Only the owner account can use it.
- `USER_STORAGE_MB`: optional storage limit for each account, 100 MB by default. The owner has no limit.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: optional, they turn on **Continue with Google** (see below).
- `APP_URL`: optional, the site address used for the Google sign-in return address, for example `https://dokie-studio.vercel.app`. Without it the address of the current request is used.

`APP_PASSWORD` is no longer used for signing in. If it is still set, your old saved provider keys stay readable in the owner account. Once you have entered them again, you can delete it.

### Accounts

- Passwords must be at least 10 characters. They are stored only as a scrypt hash, never as plain text.
- You stay signed in for 30 days on each browser, or until you sign out. Signing out ends the session only in that browser. To sign everyone out at once, change `AUTH_SECRET` (saved provider keys then have to be entered again).
- Email addresses are not verified, and there is no password reset by email yet. If someone forgets their password, you can delete their file under `accounts/` in the Blob store so they can sign up again. Their old workspace stays in the store, but the new account cannot open it.
- Wrong passwords are limited for each connection and each email address, and new accounts are limited for each connection. These counts are kept by each server instance, so they slow guessing down rather than stop it.
- Each account has a storage limit (`USER_STORAGE_MB`). Visitors use their own AI provider keys, so their writing costs you nothing.
- Data is stored under `accounts/` (one file for each account) and `users/<account id>/` (each workspace) in the Blob store. The owner's workspace stays under `workspace-data/`, where it was before.

### Becoming the owner

Email addresses are not checked, so typing your email is not enough to claim the owner workspace. On the sign-up page, open **Site owner?** and enter your `OWNER_CODE`. Signing in with Google as `OWNER_EMAIL` works too. You only need to do this once. If you already made an account with that email, enter the code on the sign-in page instead.

### Turning on Google sign-in

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create a project, set up the OAuth consent screen (External), and create an **OAuth client ID** of type *Web application*.
2. Under **Authorized redirect URIs** add `https://dokie-studio.vercel.app/api/auth/google/callback` (use your own address if it is different).
3. Copy the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel, then redeploy.

Google sign-in only works on the addresses you listed in step 2, so it is not available on preview deployments. If an email already has a password account, it cannot be opened with Google. Sign in with the password instead.

### Limits

Vercel limits each request to 4.5 MB, so hosted uploads are limited to 3 MB each. The Windows app accepts 18 MB. Page code, the sign-in pages and the pictures in `public/assets` can be fetched without signing in. Decks, uploads and settings cannot.

## Remote providers and keys

Any service with an OpenAI-compatible chat API works. Your topic and source text are sent to it. Price, limits and terms are set by the provider. Keys are never sent back to the browser:

- **Windows app:** encrypted by Windows for your user account.
- **Hosted:** encrypted in the private store with a key made from `AUTH_SECRET` and the account, so one account's key cannot open another's.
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
