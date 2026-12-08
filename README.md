# Hydraulic Mastery Engineering Hub — No-Supabase Edition

A dark-themed, static website with your Hydraulic Mastery logo. It does not use Supabase, a database server, or any backend service.

## Included
- PDF, pump/motor photo, calculations, notes and special resource categories.
- Add resources from the admin dashboard.
- Public contribution form with local pending-review workflow.
- Search, category filters, publish/unpublish, edit and delete.
- IndexedDB browser storage for resource text and attached files.
- Export/import JSON backup.
- GitHub Pages deployment.

## Important limitation (please read)
This edition stores all uploaded files and resource records in the browser's IndexedDB on the current device and browser only. It does **not** upload data to a central server. Therefore:
- A visitor's contribution is only saved on that visitor's own browser.
- The admin cannot see uploads submitted from other people's devices.
- The public website's visitors do not share one common library.
- Clearing browser data, changing browser/profile/device, or private browsing can remove or hide the local library.
- Export a backup regularly and keep it safe.

A true shared public upload library with admin approval and secure authentication requires some backend/server/database/storage service. Without one, a static GitHub Pages website cannot securely share uploads between visitors. The local admin PIN is only a convenience lock and is not secure authentication; do not use it to protect confidential content.

## Run locally
Open `index.html` in a modern browser. If browser restrictions prevent IndexedDB or file handling, run a local server:

```bash
python -m http.server 8000
```

Then visit http://localhost:8000.

## Deploy to GitHub Pages
1. Create a GitHub repository.
2. Upload `index.html`, `styles.css`, `app.js`, `README.md` and the entire `assets/` folder.
3. Commit to the `main` branch.
4. Open **Settings → Pages**.
5. Under Build and deployment, choose **Deploy from a branch**.
6. Select `main` and `/(root)`, then Save.
7. Open the published GitHub Pages URL.

No API keys, Supabase configuration, SQL setup, or environment secrets are needed.
