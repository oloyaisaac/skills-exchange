import { initializeApp, type FirebaseApp } from "@firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from "@firebase/app-check";
import { getAuth, type Auth } from "@firebase/auth";
import { getFunctions, type Functions } from "@firebase/functions";

export interface FirebaseClient {
  app: FirebaseApp;
  auth: Auth;
  functions: Functions;
  appCheck: AppCheck;
}

export interface FirebaseClientResult {
  client: FirebaseClient | null;
  missing: string[];
}

const values = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  appCheckSiteKey: import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY,
  functionsRegion: import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || "us-central1",
};

let singleton: FirebaseClient | null = null;

export function getFirebaseClient(): FirebaseClientResult {
  if (singleton) return { client: singleton, missing: [] };
  const required: Array<[keyof typeof values, string]> = [
    ["apiKey", "VITE_FIREBASE_API_KEY"],
    ["authDomain", "VITE_FIREBASE_AUTH_DOMAIN"],
    ["projectId", "VITE_FIREBASE_PROJECT_ID"],
    ["appId", "VITE_FIREBASE_APP_ID"],
    ["appCheckSiteKey", "VITE_FIREBASE_APPCHECK_SITE_KEY"],
  ];
  const missing = required.filter(([key]) => !values[key]?.trim()).map(([, name]) => name);
  if (missing.length) return { client: null, missing };

  const app = initializeApp({
    apiKey: values.apiKey,
    authDomain: values.authDomain,
    projectId: values.projectId,
    appId: values.appId,
  });
  const appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(values.appCheckSiteKey!),
    isTokenAutoRefreshEnabled: true,
  });
  singleton = {
    app,
    auth: getAuth(app),
    functions: getFunctions(app, values.functionsRegion),
    appCheck,
  };
  return { client: singleton, missing: [] };
}

export const localDemoEnabled = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_DEMO_MODE === "true";
