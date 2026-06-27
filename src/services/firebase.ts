import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyAbSW8vu-REV_tcXKrffi-5AfJtXC9xTxg",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "presensys-e57b3.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "presensys-e57b3",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "presensys-e57b3.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "232823575101",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:232823575101:web:7046258450c283369a5054",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-1YV5EMLH5Q",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

isSupported().then((supported) => {
  if (supported && firebaseConfig.measurementId) getAnalytics(app);
}).catch(() => undefined);
