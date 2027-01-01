import { useEffect, useRef, useState } from "react";
import { FcGoogle } from "react-icons/fc";

let sdk;
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      sdk = undefined;
      reject(new Error("Google unavailable"));
    };
    script.src = "https://accounts.google.com/gsi/client";
    document.head.appendChild(script);
  });
  return sdk;
}

export default function GoogleButton({ httpUrl, onCredential, divider = false }) {
  const [clientId, setClientId] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch(httpUrl + "/api/auth/config", { signal, cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(config => {
        if (!signal.aborted) setClientId(config?.clientId?.trim() || "");
      })
      .catch(() => { if (!signal.aborted) setClientId(""); });
    return () => controller.abort();
  }, [httpUrl]);

  if (!clientId) return null;
  return <>
    {divider && <div className="auth-divider">or</div>}
    <GoogleSignIn clientId={clientId} onCredential={onCredential}/>
  </>;
}

function GoogleSignIn({ clientId, onCredential }) {
  const mount = useRef(null);
  const callback = useRef(onCredential);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { callback.current = onCredential; }, [onCredential]);

  useEffect(() => {
    const element = mount.current;
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = setTimeout(() => {
      controller.abort();
      setStatus("failed");
    }, 12000);

    async function render() {
      await loadGoogle();
      if (signal.aborted) return;
      const api = window.google.accounts.id;
      api.initialize({
        client_id: clientId,
        callback: ({ credential }) => {
          if (!signal.aborted && credential) callback.current(credential);
        }
      });
      api.renderButton(element, {
        type: "standard", theme: "outline", size: "large", text: "signin_with",
        shape: "rectangular", width: Math.min(400, element.clientWidth || 320)
      });
      setStatus("ready");
    }
    render().catch(() => {
      if (!signal.aborted) setStatus("failed");
    }).finally(() => clearTimeout(timeout));
    return () => {
      controller.abort();
      clearTimeout(timeout);
      element.replaceChildren();
    };
  }, [clientId, attempt]);

  return <div className="google">
    <div className="google-mount" ref={mount}/>
    {status !== "ready" && <button type="button" className="google-placeholder"
      disabled={status !== "failed"} onClick={() => { setStatus("loading"); setAttempt(n => n + 1); }}>
      <FcGoogle size={20}/>{status === "failed" ? "Retry Google sign-in" : "Sign in with Google"}
    </button>}
    {status === "failed" && <p role="status">Google sign-in could not load.</p>}
  </div>;
}
