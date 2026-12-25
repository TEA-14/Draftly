# AI workflow

I used OpenAI Codex for scope planning, implementation, debugging, test automation and drafting documentation. I selected the proposed lightweight editor scope, approved the private repository and free deployment plan, and configured a separate Neon project. Codex generated most of the initial code and ran the automated checks.

## Iterations that changed the result

- **Persistence.** The initial plan included Prisma. The implementation uses parameterized SQL and a small database adapter instead. That kept the conditional version check and access check visible in one update, and allowed the same API tests to run against embedded PostgreSQL without cloud credentials.
- **Editor startup.** The API tests passed, but Chrome opened a blank editor. The stack trace pointed to a word-count selector reading the TipTap schema before the editor was ready. Deferring initialization fixed startup. A screenshot then showed a zero count on a populated document. The counter now mounts with the editor and the browser test checks it after reopening.
- **Sharing.** A direct link test exposed a same-page fragment change that left the library visible. The navigation handler now reloads that route so the server evaluates the current user's grant again.
- **Loading cost.** The first production build pulled the editing library into the dashboard. Splitting the editor configuration reduced the initial compressed JavaScript from about 204 KB to about 76 KB on the measured builds. The editor is downloaded on demand.

- **Quality pass.** Codex reproduced lost unsaved text by blocking a save and accepting a refresh. Same-tab recovery and a repeatable failure test were added. Export tests use the real beforeprint event and separate Chromium PDF rendering, because a native print dialog owns its tab until dismissed.

## Checks

Vitest and Supertest exercise workspace separation, roles, revocation, invalid content and competing writes. A Chrome walkthrough driven by Playwright uses the actual controls, reloads rich text, changes identities, imports plain text, and opens two tabs to reproduce a stale save. Desktop and phone-width screenshots supplement the assertions. Phone-width checks simulate a viewport rather than physical mobile hardware.
