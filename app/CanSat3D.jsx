"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

// ─────────────────────────────────────────────────────────────────────────────
// CanSat3D — rotating 3D model of EkoSat-1. Drag to rotate, tap any part to see
// what it is. Needs one dependency:  npm install three
// CAD pictures: copy the PNGs into  public/cad/  (see CAD_VIEWS below).
// ─────────────────────────────────────────────────────────────────────────────

const C = {
  bg: "#04060F", card: "#070C18", cardAlt: "#0B1120",
  accent: "#E8612A", accentSoft: "#FF7A42", blue: "#1A6CFF",
  green: "#27C47A", yellow: "#FFB800", purple: "#9B59B6", cyan: "#38BDF8",
  white: "#F0F4FF", muted: "#7A8FAD", border: "#141D30",
};

const GROUPS = {
  structure: { label: "Structure", color: C.cyan },
  power: { label: "Power", color: C.yellow },
  avionics: { label: "Avionics", color: C.blue },
  sensors: { label: "Sensors", color: C.green },
  recovery: { label: "Recovery", color: C.accent },
};

// Everything the viewer can name. Facts come from the EkoSat-1 design package.
const PARTS = {
  shell: { group: "structure", name: "Body shell", role: "3D-printed body, two half cylinders", iface: ["Figures 4 and 5"], text: "The body is printed in two half cylinders that meet along a split line down the front and back. It has vent slots so air reaches the sensors, mounting holes near the corners and cut-outs at the base." },
  lid: { group: "structure", name: "Top lid", role: "Closes the top of the body", iface: ["Figure 6"], text: "The lid is split along the same line as the body and has two ports. The CAD does not say what each port is for, so confirm that with the CAD team before it goes on the site." },
  base: { group: "structure", name: "Bottom part", role: "Base plate and mounting ring", iface: ["Figure 7"], text: "The 3D-printed bottom part closes the body and carries the lower electronics. Its rim is slightly wider than the body." },
  decks: { group: "structure", name: "Decks and standoffs", role: "Hold the boards inside the body", iface: ["Figure 8"], text: "Circular decks are held apart by standoffs inside the body. They keep the power board, the payload board and the parachute bay at fixed heights." },
  veroboard: { group: "structure", name: "Veroboard", role: "8 x 12 cm prototyping boards", iface: ["Board 1: power", "Board 2: payload"], text: "Two veroboards carry the electronics. Board 1 holds the power parts and board 2 holds the Pico W, the radio and the sensors." },
  battery: { group: "power", name: "18650 Li-ion cell and holder", role: "Main battery", iface: ["1S", "3.6 V nominal", "4.2 V full"], text: "A single 18650 lithium-ion cell powers everything. The main switch sits in series with it, so turning the switch off cuts power to the whole CanSat." },
  ip5306: { group: "power", name: "IP5306 USB-C charge module", role: "Charges the cell, 5 V output", iface: ["USB-C", "5 V out"], text: "Plug in a USB-C cable to charge the cell without opening the body. The module also gives a 5 V output, which feeds the servo and the 3.3 V regulator." },
  ams1117: { group: "power", name: "AMS1117-3.3 regulator", role: "5 V to 3.3 V", iface: ["800 mA max"], text: "Steps the 5 V supply down to 3.3 V for the Pico W, the radio and the sensors." },
  switch: { group: "power", name: "Main power switch and LED", role: "SPST switch, power LED", iface: ["470 ohm LED resistor"], text: "Switching it on makes the battery active and lights the power LED, which is the first step in the flight logic." },
  pico: { group: "avionics", name: "Raspberry Pi Pico W", role: "Flight computer", iface: ["RP2040", "MicroPython", "3.3 V"], text: "Initializes the sensors and the radio, watches for launch, reads and packs the data, and sends it to the ground station about once per second. When landing is detected it starts the buzzer and goes into recovery mode." },
  lora: { group: "avionics", name: "LoRa SX1278 Ra-02", role: "Telemetry radio", iface: ["SPI1", "433 MHz"], text: "Sends each telemetry packet to the ground station. The ground station has an identical Ra-02 on the same SPI1 pins. A uFL to SMA connector joins the radio to its antenna." },
  gps: { group: "sensors", name: "u-blox NEO-M8N GPS", role: "Position, altitude and time", iface: ["UART0", "NMEA"], text: "Gives the CanSat's position and altitude. The UTC time in each telemetry packet is decoded from its NMEA sentences." },
  imu: { group: "sensors", name: "MPU-6050 IMU (GY-521)", role: "Acceleration and rotation", iface: ["I2C1"], text: "Measures acceleration and angular rate on three axes. The flight logic goes to the landing check when no acceleration is detected, so this sensor supports landing detection." },
  light: { group: "sensors", name: "BH1750 light sensor (GY-302)", role: "Ambient light", iface: ["I2C0", "1 to 65535 lux"], text: "Measures how bright it is around the CanSat, from 1 to 65535 lux." },
  env: { group: "sensors", name: "AHT20 + BMP280 breakout", role: "Weather sensor", iface: ["I2C0"], text: "Measures temperature, humidity, pressure and altitude. It supplies the main atmosphere readings on the telemetry dashboard." },
  ina219: { group: "sensors", name: "INA219 monitor", role: "Voltage and current", iface: ["I2C1", "0 to 26 V"], text: "Watches the battery voltage and the current the CanSat draws, so power health shows up in the telemetry." },
  servo: { group: "recovery", name: "SG90 micro servo", role: "Parachute release actuator", iface: ["PWM GP28", "5 V"], text: "Moves the release so the parachute can open. A 47 microfarad capacitor smooths the servo's current draw." },
  release: { group: "recovery", name: "Parachute release", role: "3D-printed release", iface: ["Moved by the servo"], text: "The printed release holds the parachute in and lets it out when the servo turns." },
  chutebay: { group: "recovery", name: "Parachute bay", role: "3D-printed parachute compartment", iface: ["Parachute and spring"], text: "A printed compartment that holds the parachute and its spring until the release lets go." },
  buzzer: { group: "recovery", name: "Active piezo buzzer", role: "Recovery beacon", iface: ["GP26"], text: "Starts sounding when landing is detected, so the team can find the CanSat after it comes down." },
};

const ORDER = ["shell", "lid", "base", "decks", "veroboard", "battery", "ip5306", "ams1117", "switch", "pico", "lora", "gps", "imu", "light", "env", "ina219", "servo", "release", "chutebay", "buzzer"];
const SHELL_IDS = ["shell", "lid", "base"];

// Copy these files from the zip's cansat_images folder into  public/cad/
const CAD_VIEWS = [
  { src: "/cad/cansat_outer.png", title: "Outer body, front", note: "Figure 4: vent slots, mounting holes, base cut-outs" },
  { src: "/cad/cansat_outer1.png", title: "Split line", note: "Figure 5: between the two half cylinders" },
  { src: "/cad/cansat_top.png", title: "Top", note: "Figure 6: lid with two ports" },
  { src: "/cad/cansat_bottom.png", title: "Bottom", note: "Figure 7: bottom part" },
  { src: "/cad/cansat_inner.png", title: "Inside", note: "Figure 8: decks on standoffs" },
  { src: "/cad/payload_layout_1.png", title: "Payload board layout", note: "Figure 3: veroboard layout" },
];

// ── three.js helpers ─────────────────────────────────────────────────────────
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 28) => new THREE.CylinderGeometry(rt, rb, h, s);
function put(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const tagged = (id) => { const g = new THREE.Group(); g.userData.part = id; return g; };

function shellTexture() {
  const S = 1024;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, S, S);
  g.fillStyle = "#000";
  [0.26, 0.42, 0.58].forEach((v) => {
    for (let i = 0; i < 12; i++) {
      const u = 0.1 + i * (0.8 / 11);
      g.beginPath();
      if (g.roundRect) g.roundRect(u * S - 18, (1 - v) * S - 51, 36, 102, 18); else g.rect(u * S - 18, (1 - v) * S - 51, 36, 102);
      g.fill();
    }
  });
  [0.306, 0.694].forEach((u) => [0.88, 0.14].forEach((v) => {
    g.beginPath(); g.arc(u * S, (1 - v) * S, 46, 0, Math.PI * 2); g.fill();
  }));
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}

function buildModel() {
  const root = new THREE.Group();
  const H = 3.4, Y0 = 0.12;
  const shellColor = 0x86a9c6;

  const shellMat = new THREE.MeshStandardMaterial({ color: shellColor, roughness: 0.45, metalness: 0.12, side: THREE.DoubleSide, alphaMap: shellTexture(), alphaTest: 0.5 });
  const lidMat = new THREE.MeshStandardMaterial({ color: shellColor, roughness: 0.45, metalness: 0.12, side: THREE.DoubleSide });
  const lineMat = new THREE.LineBasicMaterial({ color: 0xbcd4ea, transparent: true, opacity: 0.5 });

  const halves = [];
  [0, Math.PI].forEach((start) => {
    const g = new THREE.Group();
    const body = put(g, new THREE.CylinderGeometry(1, 1, H, 48, 1, true, start, Math.PI), shellMat, 0, Y0 + H / 2, 0);
    body.userData.part = "shell";
    const lid = put(g, new THREE.CylinderGeometry(1, 1, 0.08, 48, 1, false, start, Math.PI), lidMat, 0, Y0 + H + 0.04, 0);
    lid.userData.part = "lid";
    const port = put(g, cyl(0.12, 0.12, 0.05, 24), mat(0x0d1422), start === 0 ? 0.45 : -0.45, Y0 + H + 0.1, start === 0 ? 0.25 : -0.25);
    port.userData.part = "lid";
    [Y0, Y0 + H].forEach((y) => {
      const pts = [];
      for (let t = 0; t <= 24; t++) { const a = start + (t / 24) * Math.PI; pts.push(new THREE.Vector3(Math.sin(a), y, Math.cos(a))); }
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
      ln.userData.part = "shell"; ln.userData.noPick = true;
      g.add(ln);
    });
    root.add(g);
    halves.push(g);
  });

  const base = tagged("base");
  put(base, cyl(1.06, 1.06, 0.12, 48), mat(0x7a9bb8, { roughness: 0.5 }), 0, 0.06, 0);
  put(base, cyl(0.14, 0.14, 0.02, 20), mat(0x0d1422), -0.4, -0.005, -0.3);
  put(base, cyl(0.1, 0.1, 0.02, 20), mat(0x0d1422), 0.15, -0.005, 0.2);
  root.add(base);

  const decks = tagged("decks");
  [0.82, 1.62, 2.5].forEach((y) => put(decks, cyl(0.9, 0.9, 0.05, 48), mat(0x5f7f9c, { roughness: 0.6 }), 0, y, 0));
  [[0.65, 0.65], [-0.65, 0.65], [0.65, -0.65], [-0.65, -0.65]].forEach(([x, z]) => put(decks, cyl(0.035, 0.035, 1.68, 12), mat(0xc9d2de, { metalness: 0.7, roughness: 0.3 }), x, 1.66, z));
  root.add(decks);

  const vero = tagged("veroboard");
  put(vero, box(1.2, 0.03, 0.9), mat(0xc9a24d, { roughness: 0.7 }), 0, 0.865, 0);
  put(vero, box(1.35, 0.03, 1.05), mat(0xc9a24d, { roughness: 0.7 }), 0, 1.665, 0);
  root.add(vero);

  // Power board (deck A, y ≈ 0.88)
  const battery = tagged("battery");
  put(battery, box(1.7, 0.1, 0.42), mat(0x14181f), 0, 0.2, 0);
  const cell = put(battery, cyl(0.27, 0.27, 1.55, 32), mat(0x2f6fd6, { roughness: 0.4 }), 0, 0.47, 0);
  cell.rotation.z = Math.PI / 2;
  [-0.8, 0.8].forEach((x) => { const cap = put(battery, cyl(0.2, 0.2, 0.05, 24), mat(0xcfd6e2, { metalness: 0.8, roughness: 0.25 }), x, 0.47, 0); cap.rotation.z = Math.PI / 2; });
  root.add(battery);

  const ip = tagged("ip5306");
  put(ip, box(0.5, 0.04, 0.36), mat(0x2a6fcf), -0.3, 0.9, 0.0);
  put(ip, box(0.12, 0.06, 0.16), mat(0xcfd6e2, { metalness: 0.8, roughness: 0.3 }), -0.52, 0.94, 0);
  put(ip, box(0.1, 0.05, 0.1), mat(0x101418), -0.25, 0.94, 0);
  root.add(ip);

  const ams = tagged("ams1117");
  put(ams, box(0.3, 0.04, 0.2), mat(0x8b1e2d), 0.28, 0.9, -0.22);
  put(ams, box(0.1, 0.06, 0.1), mat(0x101418), 0.28, 0.94, -0.22);
  root.add(ams);

  const sw = tagged("switch");
  put(sw, box(0.22, 0.08, 0.14), mat(0x14181f), 0.36, 0.92, 0.25);
  const lever = put(sw, box(0.04, 0.12, 0.04), mat(0xcfd6e2, { metalness: 0.7 }), 0.36, 1.0, 0.25);
  lever.rotation.z = 0.35;
  put(sw, new THREE.SphereGeometry(0.04, 16, 12), mat(0xE8612A, { emissive: 0xE8612A, emissiveIntensity: 1.2 }), 0.04, 0.92, 0.32);
  root.add(sw);

  // Payload board (deck B, y ≈ 1.69)
  const pico = tagged("pico");
  put(pico, box(0.3, 0.05, 0.72), mat(0x1f8a4c), 0, 1.7, 0);
  put(pico, box(0.12, 0.04, 0.12), mat(0x101418), 0, 1.74, 0.05);
  put(pico, box(0.12, 0.05, 0.1), mat(0xcfd6e2, { metalness: 0.8, roughness: 0.3 }), 0, 1.74, -0.34);
  put(pico, box(0.14, 0.04, 0.14), mat(0xdfe4ea, { metalness: 0.6, roughness: 0.3 }), 0, 1.74, 0.26);
  root.add(pico);

  const lora = tagged("lora");
  put(lora, box(0.24, 0.04, 0.32), mat(0x2b5fb5), -0.47, 1.7, 0.28);
  put(lora, box(0.17, 0.05, 0.17), mat(0xc4ccd8, { metalness: 0.8, roughness: 0.3 }), -0.47, 1.74, 0.3);
  put(lora, cyl(0.03, 0.03, 0.06, 12), mat(0xd4af37, { metalness: 0.9, roughness: 0.3 }), -0.47, 1.74, 0.1);
  root.add(lora);

  const gps = tagged("gps");
  put(gps, box(0.34, 0.04, 0.34), mat(0x1a3a6b), 0.45, 1.7, 0.3);
  put(gps, box(0.24, 0.06, 0.24), mat(0xd9c9a3, { roughness: 0.8 }), 0.45, 1.75, 0.3);
  root.add(gps);

  const imu = tagged("imu");
  put(imu, box(0.22, 0.04, 0.26), mat(0x1b4fa0), -0.47, 1.7, -0.33);
  put(imu, box(0.1, 0.05, 0.1), mat(0x101418), -0.47, 1.74, -0.33);
  root.add(imu);

  const light = tagged("light");
  put(light, box(0.22, 0.04, 0.2), mat(0x3b4cb8), -0.47, 1.7, -0.02);
  put(light, box(0.07, 0.05, 0.07), mat(0xe8e8ef), -0.47, 1.74, -0.02);
  root.add(light);

  const env = tagged("env");
  put(env, box(0.22, 0.04, 0.28), mat(0x6a3d9a), 0.45, 1.7, -0.04);
  put(env, box(0.09, 0.05, 0.09), mat(0xcfd6e2, { metalness: 0.7 }), 0.45, 1.74, -0.1);
  root.add(env);

  const ina = tagged("ina219");
  put(ina, box(0.22, 0.04, 0.24), mat(0x1c5aa8), 0.45, 1.7, -0.36);
  put(ina, box(0.1, 0.05, 0.08), mat(0x101418), 0.45, 1.74, -0.36);
  root.add(ina);

  const buzzer = tagged("buzzer");
  put(buzzer, cyl(0.075, 0.075, 0.13, 24), mat(0x0e1116), 0, 1.76, -0.46);
  put(buzzer, cyl(0.015, 0.015, 0.02, 10), mat(0x2a2f3a), 0, 1.83, -0.46);
  root.add(buzzer);

  // Parachute bay, servo and release (top)
  const bay = tagged("chutebay");
  put(bay, new THREE.CylinderGeometry(0.62, 0.62, 0.95, 40, 1, true), mat(0xf0e6d8, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }), 0, 3.0, 0);
  root.add(bay);

  const servo = tagged("servo");
  put(servo, box(0.5, 0.4, 0.22), mat(0x2a6fdb), 0, 2.78, 0);
  put(servo, box(0.7, 0.04, 0.22), mat(0x2a6fdb), 0, 2.88, 0);
  put(servo, cyl(0.09, 0.09, 0.06, 20), mat(0xeef1f6), 0.15, 3.01, 0);
  put(servo, box(0.46, 0.03, 0.07), mat(0xeef1f6), 0.33, 3.05, 0);
  root.add(servo);

  const release = tagged("release");
  put(release, box(0.2, 0.12, 0.12), mat(0xd0d6e0), 0.52, 2.64, 0);
  put(release, box(0.04, 0.4, 0.05), mat(0xd0d6e0), 0.52, 2.85, 0);
  root.add(release);

  // Resolve a part id for every mesh and index them
  const meshes = [];
  const byId = {};
  root.traverse((o) => {
    if (!o.isMesh && !o.isLine) return;
    if (!o.userData.part) {
      let p = o.parent;
      while (p && !p.userData.part) p = p.parent;
      o.userData.part = p ? p.userData.part : undefined;
    }
    if (o.isMesh) {
      meshes.push(o);
      (byId[o.userData.part] = byId[o.userData.part] || []).push(o);
    }
  });

  root.position.y = -1.86;
  return { root, halves, meshes, byId, shellMat, lidMat };
}

// ── component ───────────────────────────────────────────────────────────────
export default function CanSat3D() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const markerRef = useRef(null);
  const apiRef = useRef(null);
  const selRef = useRef(null);
  const autoRef = useRef(true);
  const modeRef = useRef("glass");

  const [sel, setSel] = useState(null);
  const [mode, setMode] = useState("glass");
  const [view, setView] = useState("side");
  const [auto, setAuto] = useState(true);
  const [noGL, setNoGL] = useState(false);

  selRef.current = sel;
  autoRef.current = auto;
  modeRef.current = mode;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) {
      setNoGL(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0, 11.5);

    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x1a2030, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(4, 6, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xE8612A, 1.6); rim.position.set(-5, 2, -4); scene.add(rim);
    const fill = new THREE.DirectionalLight(0x1A6CFF, 1.1); fill.position.set(5, -2, -3); scene.add(fill);

    const model = buildModel();
    const pitchG = new THREE.Group();
    const yawG = new THREE.Group();
    yawG.add(model.root);
    pitchG.add(yawG);
    scene.add(pitchG);

    const st = { yaw: 0.6, yawTarget: null, pitch: 0.18, targetPitch: 0.18, open: 0, openTarget: 0, dragging: false, lastX: 0, lastY: 0, moved: 0, t0: 0, lastTouch: 0 };

    const applyMode = (m) => {
      const solid = m !== "glass";
      model.shellMat.transparent = !solid; model.shellMat.opacity = solid ? 1 : 0.16; model.shellMat.depthWrite = solid; model.shellMat.alphaTest = solid ? 0.5 : 0; model.shellMat.needsUpdate = true;
      model.lidMat.transparent = !solid; model.lidMat.opacity = solid ? 1 : 0.16; model.lidMat.depthWrite = solid; model.lidMat.needsUpdate = true;
      st.openTarget = m === "open" ? 1 : 0;
      // face the split line toward the viewer so the inside is visible between the halves
      st.yawTarget = m === "open" ? Math.round(st.yaw / Math.PI) * Math.PI : null;
    };
    const highlight = (id) => {
      model.root.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material;
        if (!m || !m.emissive) return;
        if (m.userData.baseE === undefined) { m.userData.baseE = m.emissive.getHex(); m.userData.baseI = m.emissiveIntensity; }
        if (id && o.userData.part === id) { m.emissive.setHex(0xE8612A); m.emissiveIntensity = 0.75; }
        else { m.emissive.setHex(m.userData.baseE); m.emissiveIntensity = m.userData.baseI; }
      });
    };
    apiRef.current = {
      applyMode, highlight,
      setView: (v) => { st.targetPitch = v === "top" ? 1.25 : v === "bottom" ? -1.25 : 0.18; },
      pickAt: null, state: st, camera, model,
    };
    applyMode(modeRef.current);

    const size = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // keep the model large, but wide enough that the Open view never clips on phones
      const fit = 5.2 / (2 * Math.tan((32 * Math.PI) / 360) * camera.aspect);
      camera.position.z = Math.max(8.6, fit);
      camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(wrap);

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pick = (cx, cy) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(model.meshes, false);
      const solid = modeRef.current === "solid";
      let found = null;
      for (const h of hits) {
        const id = h.object.userData.part;
        if (!id) continue;
        const isShell = SHELL_IDS.includes(id);
        if (solid) { if (isShell) { found = id; break; } continue; }
        if (!isShell) { found = id; break; }
      }
      if (!found && !solid) for (const h of hits) { const id = h.object.userData.part; if (SHELL_IDS.includes(id)) { found = id; break; } }
      return found;
    };
    apiRef.current.pickAt = pick;

    const down = (e) => {
      st.dragging = true; st.yawTarget = null; st.lastX = e.clientX; st.lastY = e.clientY; st.moved = 0; st.t0 = performance.now();
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    };
    const move = (e) => {
      if (!st.dragging) return;
      const dx = e.clientX - st.lastX, dy = e.clientY - st.lastY;
      st.lastX = e.clientX; st.lastY = e.clientY;
      st.moved += Math.abs(dx) + Math.abs(dy);
      st.yaw += dx * 0.012;
      if (e.pointerType === "mouse") {
        st.pitch = Math.max(-1.4, Math.min(1.4, st.pitch + dy * 0.008));
        st.targetPitch = st.pitch;
      }
      st.lastTouch = performance.now();
    };
    const up = (e) => {
      if (!st.dragging) return;
      st.dragging = false;
      if (st.moved < 6 && performance.now() - st.t0 < 600) {
        const id = pick(e.clientX, e.clientY);
        setSel(id);
        if (id) setAuto(false);
      }
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", () => { st.dragging = false; });

    const v3 = new THREE.Vector3();
    const bx = new THREE.Box3();
    let last = performance.now(), raf;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (autoRef.current && !st.dragging) st.yaw += dt * 0.5;
      if (st.yawTarget !== null && !st.dragging) { st.yaw += (st.yawTarget - st.yaw) * Math.min(1, dt * 5); if (Math.abs(st.yawTarget - st.yaw) < 0.01) st.yaw = st.yawTarget; }
      st.pitch += (st.targetPitch - st.pitch) * Math.min(1, dt * 6);
      st.open += (st.openTarget - st.open) * Math.min(1, dt * 5);
      yawG.rotation.y = st.yaw;
      pitchG.rotation.x = st.pitch;
      model.halves[0].position.x = st.open * 1.15;
      model.halves[1].position.x = -st.open * 1.15;
      renderer.render(scene, camera);

      const mk = markerRef.current;
      const id = selRef.current;
      if (mk) {
        if (id && model.byId[id] && !(modeRef.current === "solid" && !SHELL_IDS.includes(id))) {
          pitchG.updateMatrixWorld(true);
          bx.makeEmpty();
          model.byId[id].forEach((m) => bx.expandByObject(m));
          bx.getCenter(v3).project(camera);
          mk.style.display = "block";
          mk.style.transform = `translate(${(v3.x * 0.5 + 0.5) * wrap.clientWidth}px, ${(-v3.y * 0.5 + 0.5) * wrap.clientHeight}px)`;
        } else mk.style.display = "none";
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      model.root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.alphaMap) o.material.alphaMap.dispose(); o.material.dispose(); }
      });
      renderer.dispose();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => { apiRef.current && apiRef.current.highlight(sel); }, [sel]);
  useEffect(() => { apiRef.current && apiRef.current.applyMode(mode); }, [mode]);
  useEffect(() => { apiRef.current && apiRef.current.setView(view); }, [view]);

  const choose = (id) => {
    setSel(id);
    setAuto(false);
    if (id && !SHELL_IDS.includes(id) && mode === "solid") setMode("glass");
  };
  const changeMode = (m) => { setMode(m); if (m === "open") setAuto(false); };
  const clear = () => { setSel(null); setAuto(true); };

  const p = sel ? PARTS[sel] : null;
  const g = p ? GROUPS[p.group] : null;

  const seg = (items, value, onChange) => (
    <div style={{ display: "inline-flex", border: `1px solid ${C.border}`, borderRadius: 8, overflow: "hidden" }}>
      {items.map(([k, label]) => (
        <button key={k} onClick={() => onChange(k)} style={{ padding: "8px 12px", background: value === k ? C.accent + "22" : "transparent", color: value === k ? C.accentSoft : C.muted, border: "none", borderRight: `1px solid ${C.border}`, fontFamily: "'Space Mono',monospace", fontSize: 10, letterSpacing: 0.8, cursor: "pointer" }}>{label}</button>
      ))}
    </div>
  );

  return (
    <section style={{ padding: "70px clamp(14px,4vw,60px)" }}>
      <style>{`
        .c3d-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 20px; align-items: start; }
        .c3d-stage { height: 520px; }
        .c3d-gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
        @keyframes c3dPulse { 0% { transform: scale(0.8); opacity: 1; } 100% { transform: scale(2.2); opacity: 0; } }
        @media (max-width: 900px) { .c3d-grid { grid-template-columns: 1fr; } .c3d-stage { height: 440px; } .c3d-gallery { grid-template-columns: 1fr 1fr; } }
        @media (max-width: 520px) { .c3d-gallery { grid-template-columns: 1fr; } }
      `}</style>
      <div style={{ maxWidth: 1280, margin: "0 auto" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div style={{ width: 26, height: 2, background: C.accent }} />
            <span style={{ fontFamily: "'Space Mono',monospace", fontSize: 10, letterSpacing: 3, color: C.accent, textTransform: "uppercase" }}>Explore the CanSat</span>
          </div>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontSize: "clamp(26px,3.6vw,46px)", fontWeight: 800, color: C.white, margin: "0 0 10px" }}>Drag to rotate. <span style={{ color: C.accent }}>Tap any part.</span></h2>
          <p style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 15, color: C.muted, maxWidth: 560, lineHeight: 1.7 }}>EkoSat-1 built from its CAD and parts list. Tap a part to see what it is and what it does, or switch the shell to Open to look inside.</p>
        </div>

        <div className="c3d-grid">
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, overflow: "hidden" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", padding: "12px 14px", borderBottom: `1px solid ${C.border}` }}>
              {seg([["glass", "Glass"], ["solid", "Solid"], ["open", "Open"]], mode, changeMode)}
              {seg([["side", "Side"], ["top", "Top"], ["bottom", "Bottom"]], view, setView)}
              <button onClick={() => setAuto((a) => !a)} style={{ padding: "8px 12px", borderRadius: 8, border: `1px solid ${auto ? C.green + "88" : C.border}`, background: "transparent", color: auto ? C.green : C.muted, fontFamily: "'Space Mono',monospace", fontSize: 10, letterSpacing: 0.8, cursor: "pointer" }}>{auto ? "Rotating" : "Paused"}</button>
            </div>
            <div ref={wrapRef} className="c3d-stage" style={{ position: "relative", background: `radial-gradient(circle at 50% 40%, ${C.blue}14, transparent 65%)` }}>
              <canvas ref={canvasRef} aria-label="3D model of the EkoSat-1 CanSat. Drag to rotate, tap a part to learn about it." style={{ width: "100%", height: "100%", display: "block", touchAction: "pan-y", cursor: "grab" }} />
              <div ref={markerRef} style={{ position: "absolute", left: 0, top: 0, display: "none", pointerEvents: "none" }}>
                <div style={{ position: "absolute", left: -7, top: -7, width: 14, height: 14, borderRadius: "50%", background: C.accent, boxShadow: `0 0 12px ${C.accent}` }} />
                <div style={{ position: "absolute", left: -7, top: -7, width: 14, height: 14, borderRadius: "50%", border: `2px solid ${C.accent}`, animation: "c3dPulse 1.4s ease-out infinite" }} />
              </div>
              {noGL && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontFamily: "'DM Sans',sans-serif", fontSize: 14, color: C.muted }}>3D view is not available on this device. Pick a part from the list to read about it.</div>}
              {!sel && !noGL && <div style={{ position: "absolute", left: 14, bottom: 12, fontFamily: "'Space Mono',monospace", fontSize: 10, color: C.muted, letterSpacing: 1 }}>Tap a part to explore</div>}
            </div>
          </div>

          <div>
            <div style={{ background: C.card, border: `1px solid ${g ? g.color + "55" : C.border}`, borderRadius: 14, padding: 20, minHeight: 230 }}>
              {p ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <span style={{ padding: "3px 10px", background: g.color + "1A", border: `1px solid ${g.color}44`, borderRadius: 20, fontSize: 11, color: g.color, fontFamily: "'Space Mono',monospace", letterSpacing: 0.8 }}>{g.label}</span>
                    <button onClick={clear} style={{ background: "none", border: "none", color: C.muted, fontFamily: "'Space Mono',monospace", fontSize: 10, letterSpacing: 1, cursor: "pointer" }}>Clear</button>
                  </div>
                  <h3 style={{ fontFamily: "'Syne',sans-serif", fontSize: 22, fontWeight: 700, color: C.white, margin: "0 0 4px" }}>{p.name}</h3>
                  <div style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 13, color: g.color, marginBottom: 12 }}>{p.role}</div>
                  <p style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 14, color: C.muted, lineHeight: 1.75, margin: "0 0 14px" }}>{p.text}</p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {p.iface.map((t) => <span key={t} style={{ fontFamily: "'Space Mono',monospace", fontSize: 10, color: C.white, background: C.cardAlt, border: `1px solid ${C.border}`, padding: "4px 9px", borderRadius: 4 }}>{t}</span>)}
                  </div>
                </>
              ) : (
                <div style={{ paddingTop: 8 }}>
                  <div style={{ fontFamily: "'Syne',sans-serif", fontSize: 20, fontWeight: 700, color: C.white, marginBottom: 8 }}>Nothing selected</div>
                  <p style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 14, color: C.muted, lineHeight: 1.75, margin: 0 }}>Tap any part of the CanSat, or pick one from the list below. Glass shows the electronics through the shell, Solid shows the printed body, and Open splits the two halves apart.</p>
                </div>
              )}
            </div>

            <div style={{ marginTop: 14, background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
              {Object.entries(GROUPS).map(([gk, gv]) => (
                <div key={gk} style={{ marginBottom: 12 }}>
                  <div style={{ fontFamily: "'Space Mono',monospace", fontSize: 9, letterSpacing: 1.6, color: gv.color, textTransform: "uppercase", marginBottom: 6 }}>{gv.label}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {ORDER.filter((id) => PARTS[id].group === gk).map((id) => (
                      <button key={id} onClick={() => choose(id)} style={{ padding: "6px 10px", borderRadius: 6, border: `1px solid ${sel === id ? gv.color : C.border}`, background: sel === id ? gv.color + "1A" : "transparent", color: sel === id ? gv.color : C.muted, fontFamily: "'DM Sans',sans-serif", fontSize: 12, cursor: "pointer" }}>{PARTS[id].name}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 12, color: C.muted, margin: "12px 0 0" }}>The 3D model is stylised from the CAD views and the parts list. Positions of the boards inside are approximate.</p>

        <div style={{ marginTop: 44 }}>
          <div style={{ fontFamily: "'Space Mono',monospace", fontSize: 10, letterSpacing: 3, color: C.accent, textTransform: "uppercase", marginBottom: 16 }}>CAD views</div>
          <div className="c3d-gallery">
            {CAD_VIEWS.map((v) => (
              <figure key={v.src} style={{ margin: 0, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, overflow: "hidden" }}>
                <div style={{ background: "#eef2f7", height: 220, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.src} alt={v.title} loading="lazy" style={{ maxWidth: "90%", maxHeight: 200, objectFit: "contain" }} />
                </div>
                <figcaption style={{ padding: "12px 14px" }}>
                  <div style={{ fontFamily: "'Syne',sans-serif", fontSize: 14, fontWeight: 700, color: C.white, marginBottom: 3 }}>{v.title}</div>
                  <div style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 12, color: C.muted }}>{v.note}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}