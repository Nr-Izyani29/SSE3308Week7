import { useState } from "react";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";

// Turn Firebase error codes into friendly messages
function friendlyError(code) {
  const messages = {
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/missing-password": "Please enter your password.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/email-already-in-use": "This email is already registered. Please log in.",
    "auth/invalid-credential": "Wrong email or password.",
    "auth/operation-not-allowed": "Email/Password sign-in is not enabled in Firebase.",
  };
  return messages[code] || "Something went wrong. Please try again.";
}

export default function Login() {
  const [mode, setMode] = useState("login"); // "login" or "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isRegister) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      // No redirect needed: App.jsx detects the login and shows the Dashboard
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand">
          <span className="brand-icon">✓</span> Final Lab: Student Task Web App </div>

        <h1>{isRegister ? "Create an account" : "Welcome back"}</h1>
        <p className="subtitle">
          {isRegister ? "Register to start managing your tasks." : "Log in to see your tasks."}
        </p>

        {error && <div className="alert error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label className="field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters" required />
          </label>
          <button className="btn-primary" disabled={busy}>
            {busy ? "Please wait..." : isRegister ? "Register" : "Login"}
          </button>
        </form>

        <p className="switch">
          {isRegister ? "Already have an account? " : "New here? "}
          <button className="link-btn" type="button"
            onClick={() => { setMode(isRegister ? "login" : "register"); setError(""); }}>
            {isRegister ? "Log in" : "Create an account"}
          </button>
        </p>
      </div>
    </main>
  );
}