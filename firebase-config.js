// Firebase Configuration File
// You need to replace this object with your actual Firebase Project Configuration.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

// TODO: Replace with your Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyCV7GUcqg4k8FiX_KY4CNHeKL92vNhmk4A",
  authDomain: "job-tracker-dwi.firebaseapp.com",
  projectId: "job-tracker-dwi",
  storageBucket: "job-tracker-dwi.firebasestorage.app",
  messagingSenderId: "1087543812938",
  appId: "1:1087543812938:web:4988280173eb9a6424d7b3",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

export { db, auth };
