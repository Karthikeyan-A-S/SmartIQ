import { useCallback, useEffect, useState } from "react";
import { FiExternalLink, FiSmartphone } from "react-icons/fi";
import Dashboard from "./Dashboard";

export default function VirtualDashboard({ device, token, httpUrl, ...props }) {
  const [pi, setPi] = useState(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [speed, setSpeed] = useState(65);
  const url = httpUrl + "/api/simulator/" + device.id;
  const request = useCallback(async (path = "", body, signal) => {
    try {
      const res = await fetch(url + path, {
        method: body ? "POST" : "GET", signal,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Could not reach the virtual Pi.");
      if (signal?.aborted) return;
      setPi(data);
      setOffline(false);
      if (body) setError("");
    } catch (err) {
      if (!signal?.aborted) {
        if (body) setError(err.message);
        else setOffline(true);
      }
    }
  }, [url, token]);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function poll() {
      await request("", undefined, controller.signal);
      if (!controller.signal.aborted) timer = setTimeout(poll, 1500);
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [request]);

  const online = pi?.online && !offline;
  const r = pi?.readings;
  const send = (mode, payload = {}) => request("/command", { mode, ...payload });
  const sensors = {
    ...r, soilMoisture: r ? r.soil + "%" : undefined,
    rainStatus: r ? r.raining ? "Raining" : "Clear" : undefined,
    pumpStatus: online ? pi.pumpStatus : "Offline", pumpSpeed: pi?.pumpSpeed,
    systemMode: pi?.systemMode
  };
  return <>
    <section className="pi-panel">
      <div>
        <small>VIRTUAL PI · {device.id}</small>
        <h1>{offline ? "Server unavailable" : online ? "Simulator online" : "Connect your simulator"}</h1>
        <p>Open the simulator and enter this ID and its passcode. No physical pump is connected.</p>
        <div className="pi-actions">
          {pi && <a href={pi.localUrl} target="_blank" rel="noopener noreferrer"><FiExternalLink/> Open Pi simulator</a>}
          <button disabled={!pi} onClick={() => request("/share", { enabled: !pi?.phoneUrl })}>
            <FiSmartphone/> {pi?.phoneUrl ? "Stop sharing" : "Share with phone"}
          </button>
        </div>
        <p>Use trusted Wi-Fi only. Phone sharing uses HTTP for 30 minutes.</p>
        {pi?.phoneUrl && <p>Open <b>{pi.phoneUrl}</b> on the same Wi-Fi. Sharing ends at {new Date(pi.until).toLocaleTimeString()}.</p>}
      </div>
      <div className="pi-controls">
        <small>SIMULATED MOTOR</small>
        <h1>{online ? pi.pumpStatus + " · " + pi.pumpSpeed + "%" : "Offline"}</h1>
        {online && <p>{pi.systemMode} · {pi.flow} L/min · {pi.volume} L delivered
          {pi.start && <> · {new Date(pi.start).toLocaleTimeString()} – {new Date(pi.end).toLocaleTimeString()}</>}</p>}
        <label>Target speed · {speed}%<input type="range" min="1" max="100" value={speed} onChange={e => setSpeed(Number(e.target.value))}/></label>
        <div className="pi-actions">
          <button disabled={!online} onClick={() => send("OVERRIDE", { state: "ON", speed })}>Start / apply</button>
          <button disabled={!online} onClick={() => send("CANCEL")}>Stop</button>
        </div>
      </div>
      <div className="pi-note">Auto starts below 40% soil moisture and stops at 60% or when raining.
        {r && <> Last sample at {new Date(r.at).toLocaleTimeString()}.</>}
        {error && <div role="alert">{error}</div>}
      </div>
    </section>
    <Dashboard {...props} token={token} httpUrl={httpUrl} sensorData={sensors} isCloudOnline={!offline && !!pi} sendCommand={send}/>
  </>;
}
