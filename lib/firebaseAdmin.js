import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

function cleanEnvValue(value) {
  if (!value) return "";

  return String(value)
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n");
}

function getServiceAccount() {
  let serviceAccount = {};

  // Option 1: Complete service-account JSON.
  const serviceAccountJSON = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (serviceAccountJSON) {
    try {
      serviceAccount = JSON.parse(
        serviceAccountJSON.trim()
      );
    } catch {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_JSON is invalid. Paste the complete Firebase service-account JSON."
      );
    }
  }

  // Option 2: Separate Vercel environment variables.
  const projectId =
    serviceAccount.project_id ||
    process.env.FIREBASE_ADMIN_PROJECT_ID;

  const clientEmail =
    serviceAccount.client_email ||
    process.env.FIREBASE_ADMIN_CLIENT_EMAIL;

  const privateKey = cleanEnvValue(
    serviceAccount.private_key ||
      process.env.FIREBASE_ADMIN_PRIVATE_KEY
  );

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin credentials missing. Check FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL and FIREBASE_ADMIN_PRIVATE_KEY."
    );
  }

  if (
    !privateKey.includes("-----BEGIN PRIVATE KEY-----") ||
    !privateKey.includes("-----END PRIVATE KEY-----")
  ) {
    throw new Error(
      "Firebase Admin private key is incomplete or invalid. Copy the complete private_key from Firebase service-account JSON. Do not use a shortened or placeholder key."
    );
  }

  return {
    projectId,
    clientEmail,
    privateKey,
  };
}

function getAdminApp() {
  const existingApp = getApps().find(
    (app) => app.name === "[DEFAULT]"
  );

  if (existingApp) {
    return existingApp;
  }

  const serviceAccount = getServiceAccount();

  const storageBucket =
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;

  if (!storageBucket) {
    throw new Error(
      "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET is missing in environment variables."
    );
  }

  return initializeApp(
    {
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId,
      storageBucket,
    },
    "[DEFAULT]"
  );
}

const adminApp = getAdminApp();

export const adminDb = getFirestore(adminApp);
export const adminStorage = getStorage(adminApp);

export default adminApp;
