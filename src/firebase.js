import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyC9g-q6eKityJs7kxZvnfQhBEqiDOHwO3I",
  authDomain: "patfit-e939c.firebaseapp.com",
  projectId: "patfit-e939c",
  storageBucket: "patfit-e939c.firebasestorage.app",
  messagingSenderId: "422644539857",
  appId: "1:422644539857:web:b86438a20bc00c002780f0",
  measurementId: "G-SK0TJS02MH"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
