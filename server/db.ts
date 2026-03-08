import { initializeApp, cert, getApps, App } from "firebase-admin/app";
import { getFirestore, Firestore } from "firebase-admin/firestore";

let app: App;

if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    app = initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });
  } else {
    // Local development fallback: uses Application Default Credentials
    // Run: firebase emulators:start  OR  gcloud auth application-default login
    app = initializeApp({ projectId: projectId || "demo-project" });
  }
} else {
  app = getApps()[0];
}

export const db: Firestore = getFirestore(app);
