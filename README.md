# Hydraulic Mastery Engineering Hub

A responsive dark-theme hydraulic engineering resource library built with HTML, CSS, JavaScript and Supabase. Designed for deployment on GitHub Pages.

## Features

- Public resource library with search and category filtering.
- Five categories: PDF Library, Pump & Motor Gallery, Calculations, Technical Notes and Special Resources.
- Supabase email/password administrator authentication.
- Admin-only upload, edit, publish/unpublish and delete.
- Supabase Storage for permanent file storage.
- PostgreSQL database with Row Level Security (RLS).
- Mobile-responsive layout.

## 1. Create a Supabase project

1. Open https://supabase.com and create a project.
2. In **Project Settings → API**, copy the **Project URL** and the **publishable/anon key**.
3. Open **SQL Editor** in the Supabase dashboard.
4. Paste the full contents of `supabase-setup.sql` and run it.
5. In **Authentication → Providers**, make sure Email provider is enabled.
6. In **Authentication → Users**, create your administrator user with your email and a strong password. Disable public sign-ups in Authentication settings if you do not want anyone to register.
7. Copy the new user's UUID from the Users page.
8. In SQL Editor, run this command with your actual UUID:

```sql
insert into public.admin_users (user_id)
values ('YOUR-AUTH-USER-UUID-HERE');
```

Only users whose UUID is in `admin_users` can write to the database or upload files. Creating an Auth user alone does not grant admin rights.

## 2. Configure the website

Open `config.js` and replace the placeholders:

```js
window.HM_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY",
  STORAGE_BUCKET: "hm-resources",
  MAX_FILE_SIZE_MB: 25
};
```

Use the Supabase **publishable key** (or legacy anon key), never the `service_role` or secret key. The publishable/anon key is intended to be used in a browser when RLS is correctly configured.

## 3. Test locally

For a simple local test, run a local static server from this folder, for example:

```bash
python -m http.server 8000
```

Then visit http://localhost:8000. Opening `index.html` directly as a `file://` URL may cause browser restrictions.

## 4. Publish with GitHub Pages

1. Create a GitHub repository, for example `hydraulic-mastery-engineering-hub`.
2. Upload `index.html`, `styles.css`, `app.js`, `config.js`, `supabase-setup.sql` and `README.md` to the repository root.
3. Commit the files to the `main` branch.
4. In GitHub, open **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select branch `main` and folder `/ (root)`, then Save.
7. Wait for GitHub Pages to publish the site. The URL appears in the Pages section.

The SQL file and README can be kept in the repository, but do not expose passwords or service-role keys. The website only needs the Supabase URL and publishable/anon key in `config.js`.

## 5. How to use the website

- Visitors can search and filter published resources.
- Select **Admin login** and sign in with the admin email/password created in Supabase.
- Add a title and category. Add model/manufacturer, tags and description where useful.
- Attach a file or enter note/calculation content.
- Tick **Publish** to make it visible to everyone. Untick to save it as a draft.
- Use Edit or Delete in the resource manager.

## Important security and operating notes

- Never put a Supabase `service_role` key, secret key, database password or personal admin password in frontend code or GitHub.
- RLS is the actual permission boundary. The UI login alone is not security.
- The `hm-resources` bucket is public so visitors can open published file links. Anyone who obtains a file URL can read that file. Do not upload confidential or private documents.
- The SQL limits uploads to 25 MB and the listed MIME types. Adjust both the bucket settings and frontend validation if you need different file types or size limits.
- If an admin account is compromised, reset its password and remove its UUID from `public.admin_users`.
- For a production site, consider custom-domain HTTPS, periodic backups, image optimisation and a review process before publishing technical documents.
- This starter project has not been connected to your Supabase project or deployed to your GitHub account. Those steps require your own account credentials and explicit actions.
