# INVENTORY – Screens / Views

This list was generated automatically from the source tree (files under `src/`). Each entry corresponds to a module that represents a full screen or a major view in the app.

| Module | Path | Description |
|--------|------|-------------|
| **Feed – MediaCreationView** | `src/modules/feed/MediaCreationView.tsx` | UI for creating a post or story (camera, gallery, caption, location, upload). |
| **Stories – StoryViewer** | `src/modules/stories/StoryViewer.tsx` | Full‑screen viewer for a story, including likes, comments and ad click handling. |
| **Stories – StoryBar** | `src/modules/stories/StoryBar.tsx` | Horizontal bar that shows the list of stories and handles taps to open a story. |
| **Public Event** | `src/modules/publicEvent/PublicEventView.tsx` | Details page for a specific vaquejada event (event info, participants, actions). |
| **Share – share‑vaquejada** | `src/modules/share/share-vaquejada.ts` | Helper that prepares a share payload (URL, image, text) for a vaquejada post. |
| **Meta – MetaTags** | `src/modules/meta/MetaTags.tsx` | Component that injects SEO meta tags; not a UI screen but part of the page head. |

*If other view components exist but are not exported from an `index.ts`, they will appear in a future run when the project expands.*