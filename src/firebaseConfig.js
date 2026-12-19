const host = typeof window !== "undefined" ? window.location.hostname : "";
const authDomain =
  ["tantra-transcripts.web.app", "tantra-transcripts.firebaseapp.com",
   "spiritual-seeker.web.app", "spiritual-seeker.firebaseapp.com",
   "srividya.web.app", "srividya.firebaseapp.com"].includes(host)
    ? host
    : "tantra-transcripts.firebaseapp.com";

export const firebaseConfig = {
  apiKey: "AIzaSyB-QjzzaA0zee5OwQdeeQBodO45SLTWpag",
  authDomain,
  projectId: "tantra-transcripts",
  storageBucket: "tantra-transcripts.firebasestorage.app",
  messagingSenderId: "464465584872",
  appId: "1:464465584872:web:d2afc3fa60e5cd91cd1f5d",
};
