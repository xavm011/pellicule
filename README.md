<img align="right" src="public/instant.svg" width="190" alt="Pellicule film camera illustration">

# Pellicule

**One shared photo album for every event.**

Guests scan a QR code, take or choose a photo on their phone, and see it appear on the big screen. No app download or registration form required.

**[Open Pellicule](https://pellicule-xavier.vercel.app/)** · [Try the demo flow](#try-it-with-two-devices) · [Run locally](#run-locally)

Built by Xavier Mortera at the AI First Paris hackathon in December 2026. The interface is in French.

<br clear="right">

## Why Pellicule?

After a party, photos are scattered across phones and group chats. Pellicule collects them in one place while the event is happening. The same album powers a mobile gallery and a full-screen slideshow.

## Try it with two devices

1. **On a laptop**, select **Créer une soirée**, enter a name and date, then open **Mur photo**. Keep the original browser session open for organizer controls.
2. **On a phone**, scan the QR code. Alternatively, open [Pellicule](https://pellicule-xavier.vercel.app/), select **Rejoindre une soirée**, and enter the six-character code the organizer gets from **Afficher le code**.
3. **Add a photo** with **Ajouter une photo**. The wall checks for updates every four seconds and advances every six seconds. Use the arrow keys to navigate or **Pause** to hold a photo.
4. **Test moderation** on the laptop. Exit the wall, choose **Masquer**, then refresh the phone gallery. Restore the photo from **Photos masquées**.

Use a test image you own. Uploads are visible to album members immediately, before moderation.

## How it works

| Component | Responsibility |
| --- | --- |
| React, TypeScript and Vite | Mobile gallery, QR codes, event creation and slideshow |
| Vercel | Serves the compiled web app |
| Supabase Auth | Creates an anonymous session for each browser |
| PostgreSQL | Stores events, membership, photo paths and visibility. Row-level security controls access. |
| Supabase Storage | Stores the images in a private bucket and serves them through short-lived signed URLs |

## Access and limits

- Anyone with a valid invitation can join and share it. Short codes last 24 hours. Expiration does not revoke existing membership. Code entry is limited to ten attempts per anonymous user every five minutes.
- The creator's anonymous session holds organizer permissions. Clearing browser data can remove access to those controls.
- Guests upload one JPEG, PNG or WebP at a time, up to 5 MiB. Storage checks the declared content type. The browser checks that the image decodes.
- Only the organizer can hide or restore a photo. Hidden files remain in storage. Previously issued links can stay valid for up to 90 seconds, and downloaded copies remain available.
- Before a large public rollout, add organizer account recovery, upload quotas and abuse protection across sessions.

## Run locally

Use Node.js 22.12+ or 24 LTS, npm and a dedicated Supabase project.

1. Enable anonymous sign-ins in Supabase Auth.
2. In the Supabase SQL Editor, run each complete migration once in order on a fresh project.

   | Migration | Purpose |
   | --- | --- |
   | [001_pellicule.sql](supabase/migrations/001_pellicule.sql) | Events, membership, invitations, private bucket and access policies |
   | [002_moderation.sql](supabase/migrations/002_moderation.sql) | Organizer controls and visibility checks |
   | [003_codes.sql](supabase/migrations/003_codes.sql) | Temporary access codes and rate limiting |

3. Install dependencies and create your local configuration.

   ```sh
   npm ci
   cp .env.example .env.local
   ```

4. Fill in `.env.local` with your project URL and publishable key.

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
   ```

   Never put a secret or service-role key in the frontend. Keep local credentials out of Git.

5. Run `npm run dev`. To check the production build, run `npm run build` followed by `npm run preview`.

## Verify and deploy

Test with separate organizer and guest browser profiles. Confirm that invalid invitations fail, that guests have no moderation controls and that hidden photos leave the guest gallery. If migration 002 skipped its permission checks on an empty project, rerun it after adding a guest and a visible photo.

`npm run deploy` builds the app and publishes a static copy to **Vercel production**. On first use, select the intended Vercel project and use the Other preset with no remote build command. Keep the local `.publish` directory for subsequent deployments.

Create the live event on the HTTPS domain before sharing the QR code. A localhost session does not carry over to the production domain.

[Third-party notices](public/licenses.txt)
