# Spiritual Seeker · ఆధ్యాత్మిక సాధకుడు

A calm study companion for Śrī Vidyā learners, in Telugu and English: a library of Telugu translations of ancient scriptures (with PDF reading, a structured contents index, favourites and access roles), plus devotional audio with lyrics and a repeat loop for daily practice. The interface switches between Telugu (default) and English.

Live site: https://srividya.web.app

## Stack

- **React 18** + **Vite 5** single-page app
- **Firebase Hosting** (site `srividya`)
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
firebase deploy --only hosting:srividya --project tantra-transcripts
```

## Data and privacy

Book metadata, PDF sources and any storage links live only in Firestore and private storage. They are **not** part of this repository. `scripts/seed-data/` and environment or credential files are ignored by git on purpose.
