import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCYQBuLqxpI0279fdtJqW8BIStuf4auWZ0",
  authDomain: "student-task-web-app.firebaseapp.com",
  projectId: "student-task-web-app",
  storageBucket: "student-task-web-app.firebasestorage.app",
  messagingSenderId: "45641286160",
  appId: "1:45641286160:web:7e40b340a3c1b4e7aa4095"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

