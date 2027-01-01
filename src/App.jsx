import VirtualDashboard from "./components/VirtualDashboard";
import React, { useState, useEffect, useRef } from "react";
import AuthScreen from "./components/AuthScreen";
import Navbar from "./components/Navbar";
import Dashboard from "./components/Dashboard";
import Analytics from "./components/Analytics";
import AddDeviceModal from "./components/AddDeviceModal";
import SettingsModal from "./components/SettingsModal";
import "./style.css";
 
import { FiPlus } from "react-icons/fi";
import "@fontsource-variable/manrope";
import "./studio.css";

const HTTP_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";
const WS_URL = HTTP_URL.replace(/^http/, "ws");

export default function App() {
  // 1. JWT now securely uses sessionStorage (wipes when tab closes)
  const [token, setToken] = useState(
    sessionStorage.getItem("smartiq_jwt") || null,
  );
  const [devices, setDevices] = useState([]);
  const [activeDevice, setActiveDevice] = useState(null);
  const [currentView, setCurrentView] = useState("dashboard");
  const [virtual, setVirtual] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const openDevice = (simulate = false) => { setVirtual(simulate); setShowAddModal(true); };
  const [showSettings, setShowSettings] = useState(false);
  const [sensorData, setSensorData] = useState({});
  const [isCloudOnline, setIsCloudOnline] = useState(false);
  const [customCrops, setCustomCrops] = useState([]);
 
  const ws = useRef(null);
 
  const activeDeviceRef = useRef(activeDevice);
  useEffect(() => {
    activeDeviceRef.current = activeDevice;
    
    // 2. Remember the selected device in localStorage so it survives refreshes
    if (activeDevice) {
      localStorage.setItem("smartiq_last_device", activeDevice.id);
    }
  }, [activeDevice]);
 
  const handleLogout = React.useCallback(() => {
    sessionStorage.removeItem("smartiq_jwt");
    localStorage.removeItem("smartiq_last_device"); // Clear device memory on logout
    sessionStorage.removeItem("smartiq_google");
    setToken(null);
    setSensorData({});
    setCurrentView("dashboard");
    setShowSettings(false);
    setShowAddModal(false);
    setDevices([]);
    setCustomCrops([]);
    setActiveDevice(null);
    ws.current?.close();
  }, []);

  // 3. 30-Minute Inactivity Auto-Logout Logic
  useEffect(() => {
    if (!token) return;

    let timeout;
    const resetTimer = () => {
      clearTimeout(timeout);
      // 30 minutes = 30 * 60 * 1000 = 1,800,000 milliseconds
      timeout = setTimeout(() => {
        alert("Session expired due to 30 minutes of inactivity. Please log in again.");
        handleLogout();
      }, 1800000);
    };

    // Listeners for any sign of life from the user
    const events = ['mousemove', 'keydown', 'scroll', 'click'];
    events.forEach(event => window.addEventListener(event, resetTimer));

    // Start the timer immediately
    resetTimer();

    return () => {
      clearTimeout(timeout);
      events.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [token, handleLogout]);

  const fetchDevices = React.useCallback(async (signal) => {
    if (!token) return;
    try {
      const res = await fetch(`${HTTP_URL}/api/devices`, {
        signal: signal instanceof AbortSignal ? signal : undefined,
        headers: { Authorization: `Bearer ${token}` },
      });
      if ([401,403].includes(res.status)) return handleLogout();
      const data = await res.json();
      setDevices(data);
      
      if (data.length > 0) {
        // 4. On refresh, look for the previously saved device
        const savedDeviceId = localStorage.getItem("smartiq_last_device");
        const previousDevice = data.find(d => d.id === savedDeviceId);
        
        if (previousDevice) {
          setActiveDevice(previousDevice);
        } else {
          setActiveDevice(data[0]);
        }
      } else setActiveDevice(null);
    } catch (err) {
      if (err.name !== "AbortError") console.error("Failed to fetch devices", err);
    }
  }, [token, handleLogout]);

  const fetchCrops = React.useCallback(async (signal) => {
    if (!token) return;
    try {
      const res = await fetch(`${HTTP_URL}/api/crops`, {
        signal: signal instanceof AbortSignal ? signal : undefined,
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCustomCrops(data);
      }
    } catch (err) {
      if (err.name !== "AbortError") console.error("Failed to fetch crops", err);
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => Promise.all([fetchDevices(controller.signal), fetchCrops(controller.signal)]);
    load();
    return () => controller.abort();
  }, [fetchDevices, fetchCrops]);
 
  useEffect(() => {
    if (!token) return;
    let stopped = false, timer;
    const connectWS = () => {
      ws.current = new WebSocket(`${WS_URL}?type=user&token=${token}`);
      ws.current.onopen = () => setIsCloudOnline(true);
      ws.current.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (
          message.type === "sensor_update" &&
          activeDeviceRef.current &&
          message.deviceId === activeDeviceRef.current.id
        ) {
          setSensorData(message.data);
        }
      };
      ws.current.onclose = () => {
        setIsCloudOnline(false);
        if (!stopped) timer = setTimeout(connectWS, 4000);
      };
    };
 
    connectWS();
    return () => { stopped = true; clearTimeout(timer); ws.current?.close(); };
  }, [token]);
 
  const handleLogin = (jwt) => {
    sessionStorage.setItem("smartiq_jwt", jwt);
    setToken(jwt);
  };
 

 
  const sendCommand = (mode, payload = {}) => {
    if (!activeDevice) return alert("Select a device first.");
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          action: "send_command",
          targetDeviceId: activeDevice.id,
          payload: { mode, ...payload },
        }),
      );
    } else {
      alert("Local server is offline.");
    }
  };
 
  if (!token) return <AuthScreen onLogin={handleLogin} httpUrl={HTTP_URL} />;
 
  return (
    <div id="appScreen">
      <Navbar
        devices={devices}
        activeDevice={activeDevice}
        setActiveDevice={setActiveDevice}
        setCurrentView={setCurrentView}
        currentView={currentView}
        onLogout={handleLogout}
        onAddDevice={() => openDevice()}
        onOpenSettings={() => setShowSettings(true)}
      />
 
      {!activeDevice ? (
        <main className="studio">
          <section className="welcome">
            <small>SMARTIQ / GET STARTED</small>
            <h1>Your farm workspace</h1>
            <p>Connect a device for live readings or simulate a Raspberry Pi to try the sensors and motor controls.</p>
            <button className="solid" onClick={() => openDevice(true)}>Simulate a Pi</button>
            <button className="outline" onClick={() => openDevice()}><FiPlus /> Add device</button>
          </section>
        </main>
      ) : currentView === "dashboard" && activeDevice.simulated ? (
        <VirtualDashboard key={activeDevice.id} device={activeDevice} token={token} httpUrl={HTTP_URL} customCrops={customCrops} refreshCrops={fetchCrops}/>
      ) : currentView === "dashboard" ? (
        <Dashboard
          sensorData={sensorData}
          isCloudOnline={isCloudOnline}
          sendCommand={sendCommand}
          customCrops={customCrops}
          refreshCrops={fetchCrops}
          token={token}
          httpUrl={HTTP_URL}
        />
      ) : (
        <Analytics key={activeDevice.id} activeDevice={activeDevice} httpUrl={HTTP_URL} token={token} />
      )}
 
      {showAddModal && (
        <AddDeviceModal initialSimulation={virtual}
          onClose={() => setShowAddModal(false)}
          token={token}
          httpUrl={HTTP_URL}
          refreshDevices={id => { if (id) localStorage.setItem("smartiq_last_device", id); setCurrentView("dashboard"); fetchDevices(); }}
        />
      )}
      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          activeDevice={activeDevice}
          token={token}
          httpUrl={HTTP_URL}
          refreshDevices={fetchDevices}
          onLogout={handleLogout}
          customCrops={customCrops}
          refreshCrops={fetchCrops}
        />
      )}
    </div>
  );
}