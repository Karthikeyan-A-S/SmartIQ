import { useState, useCallback } from "react";
import { PiPlantFill } from "react-icons/pi";
import { FiArrowRight, FiEye, FiEyeOff } from "react-icons/fi";
import GoogleButton from "./GoogleButton";

export default function AuthScreen({ httpUrl, onLogin }) {
  const [signup, setSignup] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = useCallback(async (action, body) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(httpUrl + "/api/auth/" + action, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const data = await response.json();
      if (!response.ok) return setError(data.error);
      sessionStorage.setItem("smartiq_google", String(data.google));
      onLogin(data.token);
    } catch { setError("Cannot reach the local SmartIQ server."); }
    finally { setBusy(false); }
  }, [httpUrl, onLogin]);
  const google = useCallback(credential => submit("google", { credential }), [submit]);

  return <main className="entry">
    <section className="valley">
      <strong><PiPlantFill /> SmartIQ</strong>
      <div><small>PRECISION IRRIGATION</small><h1>Every drop<br/>has a purpose.</h1></div>
    </section>
    <section className="signin">
      <form onSubmit={e => {
        e.preventDefault();
        submit(signup ? "register" : "login", Object.fromEntries(new FormData(e.currentTarget)));
      }}>
        <small>FARM WORKSPACE</small>
        <h1>{signup ? "Create your account" : "Welcome back"}</h1>
        <p>{signup ? "Start with a device or explore a simulated farm." : "Sign in to manage your irrigation."}</p>
        <label htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        <label htmlFor="password">Password</label>
        <div className="password">
          <input id="password" name="password" type={visible ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : 1} placeholder={signup ? "At least 8 characters" : "Enter your password"} required />
          <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? <FiEyeOff/> : <FiEye/>}</button>
        </div>
        {error && <div role="alert">{error}</div>}
        <button className="solid" disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"} <FiArrowRight/></button>
        <GoogleButton divider httpUrl={httpUrl} onCredential={google}/>
        <footer>{signup ? "Already registered?" : "New to SmartIQ?"} <button type="button" onClick={() => { setSignup(!signup); setVisible(false); setError(""); }}>{signup ? "Sign in" : "Create account"}</button></footer>
      </form>
    </section>
  </main>;
}
