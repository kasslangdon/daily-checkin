# Daily Check-in

A personal mental-health app: a customizable daily checklist with push reminders, an end-of-day mood check-in, and an Insights page that shows how your days are trending.

## How it's built

- **App:** plain HTML, CSS and JavaScript in this folder, no build step. It installs to your phone's home screen as a web app.
- **Backend:** Supabase (sign-in, database, and a reminder function that runs every minute).
- **Hosting:** GitHub Pages, served from the `main` branch root.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app |
| `sw.js` | Service worker that shows reminder notifications |
| `manifest.webmanifest`, `*.png` | Home-screen install info and icons |
| `supabase/migrations/` | Database tables and security rules |
| `supabase/functions/send-reminders/` | Sends checklist and mood reminders |

The keys in `app.js` are Supabase's public (publishable) keys, which are meant to be in the app. Your data is protected by row-level security, so each signed-in user can only see their own records. Private keys live in Supabase Vault, not in this repo.

## Support

If you're having a hard time, you can call or text 988 any time.
