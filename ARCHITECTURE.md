# Draftly architecture

## The product decision

The most important interaction is the handoff from writer to reviewer. I prioritized a document that survives refresh, a clear saved state and permissions that apply to the API. The demo uses three seeded identities so reviewers can try all sides of that interaction immediately.

## Request flow

1. React loads a document list from Express. The list query returns metadata without the full document bodies. The browser downloads TipTap only when a document opens.
2. TipTap produces structured JSON. The editor and server share an extension configuration. The server validates the tree against the schema and limits depth, size and supported formatting.
3. The client waits 650 ms after a change and serializes saves. Edits made during a request go into the next snapshot. Back, Share and the save button flush changes. A failed request retains local edits and exposes a retry action.
4. Each update checks ownership or an editor grant and the expected document version in one SQL update. If another writer saved first, the server returns HTTP 409 and the editor offers a reload after the user has had a chance to copy their changes. This avoids silent overwrites without introducing real-time merging.

## Storage and access

Express uses parameterized PostgreSQL queries through pg. The same queries run locally with PGlite. A small schema and conditional updates made direct SQL sufficient here. Browser storage selects the space and demo user. If navigation interrupts a save, session storage can also hold unsaved edits for that tab, user and document. Recovery requires a successful read and a writable role. A stale recovered version blocks writes until the user reloads.

- draftly_spaces isolates each browser's sandbox. Initialization uses a single database statement to seed examples once.
- draftly_users names the three demo identities.
- draftly_docs stores owner, space, title, content, version and last edit time. An index supports recent documents by space.
- draftly_access stores one editor or viewer grant per document and member. Deleting a document cascades to its grants.

Owners can rename, delete and manage access. Editors can change only the body. Viewers can only read. Revocation affects future requests. An already open page can still display previously loaded content.

## PDF export

The editor uses the browser print pipeline with print-only A4 styling. It preserves selectable text and lists and removes controls, alerts and editor height restrictions. The title is omitted when the first block already repeats it. Reviewers choose Save as PDF in their system dialog.

## Boundaries and next steps

This demo trusts the selected identity within a sandbox. For production, replace the demo headers with verified sessions, add workspace membership and implement retention and quotas. A browser that loses its workspace key cannot recover the sandbox through the UI.

With another two to four hours I would add a save-as-copy action for conflicting edits, make pending changes recoverable across a browser crash, and test offline recovery and keyboard navigation more broadly. Real-time co-editing, attachments, DOCX conversion and version history are outside this release.
