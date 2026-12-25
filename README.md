# Draftly

A document workspace for a small team. Create or import a draft, format it, and let a teammate review or edit it. The owner controls access.

## Two-minute review

1. Open the app in a regular browser window. **Alex Morgan** is selected automatically. You do not need an account or password.
2. Choose **New document**. Rename it at the top, add a heading and a list, then wait for **Saved**. Reload to verify formatting.
3. Choose **Share** and set **Sara Ahmed** to Editor and **James Wilson** to Viewer. Each change saves immediately.
4. Use the back arrow, then the profile switcher at the bottom left (top right on phones). Switch to Sara and open **Shared with me**. Make an edit, wait for **Saved**, then switch to James and open the same document. James can read it and has no formatting toolbar.
5. Return as Alex. Reopen to see Sara's changes. Set James to **No access**. His list and the API will no longer allow access.
6. Choose **Import .txt** and select the supplied sample.txt. Try the search box and the document's three-dot menu to rename or delete it.

Use the same browser profile and origin for all three identities. Separate browsers get separate demo spaces. The workspace key lives in local storage and the active identity in session storage. Clearing site data disconnects the browser from that space. No credentials are required. This is a simulated identity system. Use sample content only.

## Export PDF

Open a document and choose **Export PDF** in the header (download icon on narrow screens). In the browser print dialog select **Save as PDF** and turn off browser headers and footers. The export prints the current on-screen draft, including unsaved text, and leaves out the workspace UI. No external conversion service is involved. System print options differ by device.

If a refresh interrupts an edit, Draftly tries to recover it in the same tab. Choose Retry if the saved version is unchanged. If a newer version exists, copy your changes before reloading. This is best-effort recovery, not offline synchronization.

## Run locally

Install Node.js 24 and npm. From the unzipped source folder run

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4321. A local PostgreSQL-compatible PGlite database is created under .local/db automatically. Stop the server before starting another process against that folder. No cloud account is required.

For hosted PostgreSQL, copy .env.example to .env and set DATABASE_URL to a connection URL for a fresh database. The server creates its tables on startup. Keep secrets out of version control. Production requires DATABASE_URL.

For hot reload, keep the API running on 4321 and run `npm run dev` in another terminal. Vite proxies /api. The Vite port has a separate browser workspace.

## Verification

- `npm test` runs Vitest and Supertest against an isolated, in-memory PGlite instance. It does not touch the hosted database.
- With the app running and Google Chrome installed, run `node tests/browser.mjs`. It opens a fresh browser workspace, writes example records and saves screenshots under docs/screenshots. Set TEST_URL to target another running instance.
- Run `node tests/quality.mjs` with the server running for file boundaries, PDF print events and rendering, shortcut keys, slow saves, refresh recovery and revocation. Chromium writes test PDFs to .local/qa.
- `npm run build` type-checks TypeScript and builds the client. GET /health checks the database.

## Scope

Import accepts nonempty UTF-8 .txt files up to 100 KiB and 5,000 lines. The browser converts plain text to editable paragraphs and sends structured JSON. It never renders the file as HTML or stores the original file. Requests are limited to 1 MB. A workspace supports up to 100 documents in ordinary use.

Updates are visible after reopening a document. Conflicting saves show a warning. Copy any unsaved text before reloading the newer version. Deleting a document also removes its sharing grants.

## Deployment

render.yaml defines a single free Node web service. Set DATABASE_URL in Render, use the main branch and check /health. Express serves the Vite build and API on one origin. A sleeping service can take time to start. Reviewers do not need to configure anything for the hosted app.

See ARCHITECTURE.md and AI_WORKFLOW.md for design and testing decisions.
