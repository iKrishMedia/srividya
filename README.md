# Spiritual Seeker · ఆధ్యాత్మిక సాధకుడు

A Telugu and English web app for a private spiritual community: a library of Telugu translation books (with PDF reading, contents index, favourites and access roles) and a devotional audio player. The interface switches between Telugu (default) and English.

Live site: https://spiritual-seeker.web.app

## Stack

- **React 18** + **Vite 5** single-page app
- **Firebase Hosting** (site `spiritual-seeker`)
- **Cloud Firestore** for member profiles, access roles and the book catalog
- **Firebase Authentication** (Google sign-in and email/password)
- Runs on the free Firebase **Spark** plan

## Run locally

```bash
npm install
npm run dev      # start the dev server
npm run build    # production build into dist/
npm run preview  # preview the production build
```

## Deploy

```bash
npm run build
firebase deploy --only hosting:spiritual-seeker --project tantra-transcripts
```

## Data and privacy

Book metadata, PDF sources and any storage links live only in Firestore and private storage. They are **not** part of this repository. `scripts/seed-data/` and environment or credential files are ignored by git on purpose.
