"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { FirebaseReading } from "../lib/firebase-reading";
import {
  PROTOTYPE_CAMERA_PRESETS,
  getPrototypePart,
  type PrototypeCameraPreset,
  type PrototypePartId,
} from "../lib/prototype-spec";

type ViewerProps = {
  reading: FirebaseReading | null;
  selectedPart: PrototypePartId;
  onSelectPart: (id: PrototypePartId) => void;
  focusRequest: { part: PrototypePartId; seq: number } | null;
};

function createSolarTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#162032";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cols = 4;
  const rows = 9;
  const pad = 12;
  const cellW = (canvas.width - pad * 2) / cols;
  const cellH = (canvas.height - pad * 2) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * cellW + 3;
      const y = pad + r * cellH + 3;
      const w = cellW - 6;
      const h = cellH - 6;
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, "#101b2e");
      grad.addColorStop(0.5, "#192b47");
      grad.addColorStop(1, "#0f192b");
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Subtle silver collector lines
      ctx.strokeStyle = "rgba(195, 214, 236, 0.22)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 5; i++) {
        const ly = y + (h * i) / 6;
        ctx.beginPath();
        ctx.moveTo(x, ly);
        ctx.lineTo(x + w, ly);
        ctx.stroke();
      }
      // Vertical silver busbars
      ctx.strokeStyle = "rgba(218, 228, 240, 0.55)";
      ctx.lineWidth = 1.6;
      for (const frac of [0.33, 0.67]) {
        const lx = x + w * frac;
        ctx.beginPath();
        ctx.moveTo(lx, y);
        ctx.lineTo(lx, y + h);
        ctx.stroke();
      }
    }
  }

  // White inter-cell grid lines
  ctx.strokeStyle = "rgba(232, 238, 246, 0.72)";
  ctx.lineWidth = 3;
  for (let c = 0; c <= cols; c++) {
    const x = pad + c * cellW;
    ctx.beginPath();
    ctx.moveTo(x, pad);
    ctx.lineTo(x, canvas.height - pad);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = pad + r * cellH;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(canvas.width - pad, y);
    ctx.stroke();
  }

  // Corner diamonds
  ctx.fillStyle = "rgba(232, 238, 246, 0.85)";
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const cx = pad + c * cellW;
      const cy = pad + r * cellH;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function drawLcdCanvas(canvas: HTMLCanvasElement, reading: FirebaseReading | null) {
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;

  // Classic 20x4 blue I2C LCD backlight
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#1045a8");
  bg.addColorStop(1, "#0b3482");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Faint character cell grid
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  const padX = 16;
  const padY = 16;
  const cellW = (w - padX * 2) / 20;
  const cellH = (h - padY * 2) / 4;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 20; c++) {
      ctx.fillRect(padX + c * cellW + 1.5, padY + r * cellH + 3, cellW - 3, cellH - 6);
    }
  }

  const fmt = (val: number | null | undefined, digits: number, fallback: string) =>
    typeof val === "number" && Number.isFinite(val) ? val.toFixed(digits) : fallback;

  const ph = fmt(reading?.ph, 2, "8.14");
  const doVal = fmt(reading?.do, 2, "8.95");
  const tds = fmt(reading?.tds, 0, "118");
  const tur = fmt(reading?.tur, 1, "11.6");
  const temp = fmt(reading?.temp, 1, "27.1");

  const lines = [
    `S: 0      Tur: ${tur.padEnd(5, " ")}`,
    `P: ${ph.padEnd(6, " ")} Tm:  ${temp}`,
    `O: ${doVal.padEnd(6, " ")} 12V: OK`,
    `T: ${tds.padEnd(6, " ")} LSPU-WQ`,
  ];

  ctx.fillStyle = "#e6f4ff";
  ctx.font = "bold 25px Consolas, 'Courier New', monospace";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    ctx.fillText(line, padX + 4, padY + cellH * (i + 0.52));
  });
}

function tagGroup(object: THREE.Object3D, partId: PrototypePartId) {
  object.traverse((child) => {
    child.userData.partId = partId;
  });
}

export default function PrototypeViewer({ reading, selectedPart, onSelectPart, focusRequest }: ViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [lidOpen, setLidOpen] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [showWater, setShowWater] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoveredPart, setHoveredPart] = useState<PrototypePartId | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const stateRef = useRef({
    lidOpen: false,
    exploded: false,
    showWater: true,
    autoRotate: true,
    selectedPart,
  });
  const cameraGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const lcdCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lcdTextureRef = useRef<THREE.CanvasTexture | null>(null);
  const onSelectRef = useRef(onSelectPart);
  onSelectRef.current = onSelectPart;

  useEffect(() => {
    stateRef.current.lidOpen = lidOpen;
  }, [lidOpen]);
  useEffect(() => {
    stateRef.current.exploded = exploded;
  }, [exploded]);
  useEffect(() => {
    stateRef.current.showWater = showWater;
  }, [showWater]);
  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    stateRef.current.selectedPart = selectedPart;
  }, [selectedPart]);

  // Keep the 3D LCD texture synchronized with live dashboard readings
  useEffect(() => {
    if (!lcdCanvasRef.current || !lcdTextureRef.current) return;
    drawLcdCanvas(lcdCanvasRef.current, reading);
    lcdTextureRef.current.needsUpdate = true;
  }, [reading]);

  // Smoothly focus camera when user selects a component from the inspector list
  useEffect(() => {
    if (!focusRequest) return;
    const part = getPrototypePart(focusRequest.part);
    if (part.requiresOpenLid) setLidOpen(true);
    if (part.category === "Sensors") setShowWater(false);
    setAutoRotate(false);
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...part.cameraPosition),
      target: new THREE.Vector3(...part.cameraTarget),
    };
  }, [focusRequest]);

  function applyPreset(preset: PrototypeCameraPreset) {
    if (typeof preset.openLid === "boolean") setLidOpen(preset.openLid);
    if (typeof preset.showWater === "boolean") setShowWater(preset.showWater);
    if (preset.id === "isometric") setExploded(false);
    setAutoRotate(preset.id === "isometric");
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...preset.position),
      target: new THREE.Vector3(...preset.target),
    };
  }

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglError("WebGL 3D rendering is unavailable in this browser context.");
      return;
    }

    const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setAutoRotate(false);
      stateRef.current.autoRotate = false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 480);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 640) / (container.clientHeight || 480),
      0.1,
      100,
    );
    camera.position.set(4.6, 3.1, 4.9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.8;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.88;
    controls.target.set(0, 0.35, 0);
    controls.update();

    const cancelGoalOnUserInput = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener("start", cancelGoalOnUserInput);

    // Studio + lakeside daylight lighting
    const hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0xcabca8, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff7ec, 1.85);
    sunLight.position.set(5.5, 8.5, 4.8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 22;
    sunLight.shadow.camera.left = -4.5;
    sunLight.shadow.camera.right = 4.5;
    sunLight.shadow.camera.top = 4.5;
    sunLight.shadow.camera.bottom = -4.5;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.7);
    fillLight.position.set(-5, 3, -4);
    scene.add(fillLight);

    const underLight = new THREE.PointLight(0x7dd3fc, 0.85, 8);
    underLight.position.set(1.2, -1.8, 1.8);
    scene.add(underLight);

    // Shared materials (cloned per selectable group so highlight tints work cleanly)
    const pvcOrangeMat = new THREE.MeshStandardMaterial({ color: 0xe3561f, roughness: 0.32, metalness: 0.06 });
    const pvcCapMat = new THREE.MeshStandardMaterial({ color: 0xd44b18, roughness: 0.36, metalness: 0.05 });
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.78 });
    const stainlessMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 });
    const blackDrumMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.45, metalness: 0.14 });
    const darkRubberMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.72, metalness: 0.08 });
    const enclosureWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.36, metalness: 0.08 });
    const enclosureInteriorMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.65, metalness: 0.1 });
    const redSwitchMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const pcbBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.2 });
    const pcbDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.22 });
    const pcbGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.42, metalness: 0.2 });
    const relayBlueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3, metalness: 0.1 });
    const batteryBlackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55, metalness: 0.12 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.7 });

    const solarTex = createSolarTexture();
    const solarFaceMat = new THREE.MeshStandardMaterial({
      map: solarTex,
      roughness: 0.18,
      metalness: 0.32,
    });

    const lcdCanvas = document.createElement("canvas");
    lcdCanvas.width = 512;
    lcdCanvas.height = 176;
    drawLcdCanvas(lcdCanvas, reading);
    const lcdTex = new THREE.CanvasTexture(lcdCanvas);
    lcdTex.colorSpace = THREE.SRGBColorSpace;
    lcdCanvasRef.current = lcdCanvas;
    lcdTextureRef.current = lcdTex;
    const lcdScreenMat = new THREE.MeshStandardMaterial({
      map: lcdTex,
      emissive: 0x1e40af,
      emissiveMap: lcdTex,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    // Root buoy group (for gentle buoyant floating)
    const buoyRoot = new THREE.Group();
    scene.add(buoyRoot);

    // Explodable sub-assembly groups
    const pontoonGroup = new THREE.Group();
    const drumGroup = new THREE.Group();
    const enclosureGroup = new THREE.Group();
    const controllersGroup = new THREE.Group();
    const lcdGroup = new THREE.Group();
    const powerGroup = new THREE.Group();
    const gpsGroup = new THREE.Group();
    const lidPivot = new THREE.Group();
    const solarLidGroup = new THREE.Group();
    const probeDoGroup = new THREE.Group();
    const probePhTdsGroup = new THREE.Group();
    const probeTempTurGroup = new THREE.Group();

    buoyRoot.add(pontoonGroup, drumGroup, enclosureGroup, probeDoGroup, probePhTdsGroup, probeTempTurGroup);
    enclosureGroup.add(controllersGroup, lcdGroup, powerGroup, gpsGroup, lidPivot);
    lidPivot.position.set(0, 1.335, -0.46);
    lidPivot.add(solarLidGroup);

    // ---------------------------------------------------------
    // 1. TWIN ORANGE PVC PONTOONS + ALUMINUM CATAMARAN FRAME
    // ---------------------------------------------------------
    const pipeXPositions = [-1.78, -1.42, 1.42, 1.78];
    const pipeLength = 3.65;
    const pipeRadius = 0.155;
    const pipeGeo = new THREE.CylinderGeometry(pipeRadius, pipeRadius, pipeLength, 28);
    const capGeo = new THREE.CylinderGeometry(pipeRadius + 0.018, pipeRadius + 0.018, 0.16, 28);
    const capEndGeo = new THREE.SphereGeometry(pipeRadius + 0.015, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const clampGeo = new THREE.TorusGeometry(pipeRadius + 0.012, 0.014, 10, 28);

    pipeXPositions.forEach((px) => {
      const pipe = new THREE.Mesh(pipeGeo, pvcOrangeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 0.0, 0);
      pipe.castShadow = true;
      pipe.receiveShadow = true;
      pontoonGroup.add(pipe);

      for (const side of [-1, 1]) {
        const cap = new THREE.Mesh(capGeo, pvcCapMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(px, 0.0, side * (pipeLength / 2 - 0.02));
        cap.castShadow = true;
        pontoonGroup.add(cap);

        const dome = new THREE.Mesh(capEndGeo, pvcCapMat);
        dome.rotation.x = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        dome.scale.set(1, 0.35, 1);
        dome.position.set(px, 0.0, side * (pipeLength / 2 + 0.06));
        pontoonGroup.add(dome);
      }

      // Straps securing pipes to aluminum angle bars
      for (const cz of [-0.95, 0.95]) {
        const clamp = new THREE.Mesh(clampGeo, darkRubberMat);
        clamp.position.set(px, 0.0, cz);
        pontoonGroup.add(clamp);
      }
    });

    // Aluminum angle-bar crossbeams spanning both pontoon pairs
    const crossBarWidth = 4.02;
    const crossBarVertGeo = new THREE.BoxGeometry(crossBarWidth, 0.085, 0.018);
    const crossBarHorizGeo = new THREE.BoxGeometry(crossBarWidth, 0.018, 0.085);
    for (const bz of [-0.95, 0.95]) {
      const vert = new THREE.Mesh(crossBarVertGeo, aluminumMat);
      vert.position.set(0, 0.21, bz);
      vert.castShadow = true;
      vert.receiveShadow = true;
      pontoonGroup.add(vert);

      const horiz = new THREE.Mesh(crossBarHorizGeo, aluminumMat);
      horiz.position.set(0, 0.175, bz + (bz > 0 ? -0.032 : 0.032));
      horiz.castShadow = true;
      pontoonGroup.add(horiz);
    }

    // Side longitudinal rails linking front & rear crossbars above each pontoon pair
    const sideRailGeo = new THREE.BoxGeometry(0.055, 0.045, 1.98);
    for (const sx of [-1.6, 1.6]) {
      const rail = new THREE.Mesh(sideRailGeo, aluminumMat);
      rail.position.set(sx, 0.19, 0);
      rail.castShadow = true;
      pontoonGroup.add(rail);
    }

    // Diagonal aluminum braces from crossbars to central drum collar (matching Appendix A & E)
    const addBrace = (a: THREE.Vector3, b: THREE.Vector3, radius = 0.022) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const brace = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.1, radius * 1.3, len), aluminumMat);
      brace.position.copy(a).add(b).multiplyScalar(0.5);
      brace.lookAt(b);
      brace.castShadow = true;
      pontoonGroup.add(brace);
    };

    const collarY = 0.2;
    addBrace(new THREE.Vector3(-1.32, 0.21, 0.95), new THREE.Vector3(-0.62, collarY, 0.34));
    addBrace(new THREE.Vector3(1.32, 0.21, 0.95), new THREE.Vector3(0.62, collarY, 0.34));
    addBrace(new THREE.Vector3(-1.32, 0.21, -0.95), new THREE.Vector3(-0.62, collarY, -0.34));
    addBrace(new THREE.Vector3(1.32, 0.21, -0.95), new THREE.Vector3(0.62, collarY, -0.34));

    // Inner cross struts flanking the black drum
    const drumCollar = new THREE.Mesh(new THREE.TorusGeometry(0.675, 0.026, 12, 42), aluminumMat);
    drumCollar.rotation.x = Math.PI / 2;
    drumCollar.position.set(0, 0.2, 0);
    pontoonGroup.add(drumCollar);

    // Front-center stainless vertical sensor mast + horizontal T-bar (matching Appendix A photo 1!)
    const mastPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.12, 16), stainlessMat);
    mastPost.position.set(0.0, 0.76, 0.74);
    mastPost.castShadow = true;
    pontoonGroup.add(mastPost);
    const mastFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 18), stainlessMat);
    mastFlange.position.set(0.0, 0.56, 0.74);
    pontoonGroup.add(mastFlange);
    const mastFoot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.24), stainlessMat);
    mastFoot.position.set(0.0, 0.22, 0.82);
    pontoonGroup.add(mastFoot);
    const sensorTBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 14), stainlessMat);
    sensorTBar.rotation.z = Math.PI / 2;
    sensorTBar.position.set(0.0, 0.23, 0.88);
    sensorTBar.castShadow = true;
    pontoonGroup.add(sensorTBar);

    tagGroup(pontoonGroup, "pontoons");

    // ---------------------------------------------------------
    // 2. CENTRAL BLACK WATER DRUM & LOWER COUNTERWEIGHT BALLAST
    // ---------------------------------------------------------
    const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.63, 1.14, 40), blackDrumMat);
    drumBody.position.set(0, 0.14, 0);
    drumBody.castShadow = true;
    drumBody.receiveShadow = true;
    drumGroup.add(drumBody);

    // Molded horizontal barrel ribs (kept cleanly below drum top to avoid z-fighting)
    for (const ry of [-0.22, 0.08, 0.42, 0.67]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.654, 0.016, 10, 42), blackDrumMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0, ry, 0);
      drumGroup.add(rib);
    }

    tagGroup(drumGroup, "water-drum");

    // ---------------------------------------------------------
    // 3. SQUARE ELECTRONICS ENCLOSURE, RED SWITCHES, TOP RIM & HORIZONTAL 80mm FANS
    // ---------------------------------------------------------
    const boxW = 0.92;
    const boxH = 0.56;
    const boxD = 0.92;
    const wallT = 0.04;
    const boxBottomY = 0.725;
    const boxMidY = boxBottomY + boxH / 2;
    const boxTopY = boxBottomY + boxH;

    // Floor deck (sits cleanly above drum top at y=0.71 with zero z-fighting)
    const boxFloor = new THREE.Mesh(new THREE.BoxGeometry(boxW - 0.01, 0.04, boxD - 0.01), enclosureInteriorMat);
    boxFloor.position.set(0, boxBottomY + 0.02, 0);
    boxFloor.receiveShadow = true;
    enclosureGroup.add(boxFloor);

    // 4 outer white walls (non-overlapping corners to prevent z-fighting)
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, wallT), enclosureWhiteMat);
    frontWall.position.set(0, boxMidY, boxD / 2 - wallT / 2);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;
    enclosureGroup.add(frontWall);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, wallT), enclosureWhiteMat);
    backWall.position.set(0, boxMidY, -boxD / 2 + wallT / 2);
    backWall.castShadow = true;
    enclosureGroup.add(backWall);

    const sideSpan = boxD - wallT * 2 - 0.006;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, boxH, sideSpan), enclosureWhiteMat);
    leftWall.position.set(-boxW / 2 + wallT / 2, boxMidY, 0);
    leftWall.castShadow = true;
    enclosureGroup.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, boxH, sideSpan), enclosureWhiteMat);
    rightWall.position.set(boxW / 2 - wallT / 2, boxMidY, 0);
    rightWall.castShadow = true;
    enclosureGroup.add(rightWall);

    // Flat silver aluminum top rim framing the open bay (matching Appendix A photo 2!)
    const rimT = 0.075;
    const rimH = 0.018;
    const rimFront = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.01, rimH, rimT), aluminumMat);
    rimFront.position.set(0, boxTopY + rimH / 2, boxD / 2 - rimT / 2);
    enclosureGroup.add(rimFront);
    const rimBack = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.01, rimH, rimT), aluminumMat);
    rimBack.position.set(0, boxTopY + rimH / 2, -boxD / 2 + rimT / 2);
    enclosureGroup.add(rimBack);
    const rimSideLen = boxD - rimT * 2 - 0.004;
    const rimLeft = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, rimSideLen), aluminumMat);
    rimLeft.position.set(-boxW / 2 + rimT / 2, boxTopY + rimH / 2, 0);
    enclosureGroup.add(rimLeft);
    const rimRight = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, rimSideLen), aluminumMat);
    rimRight.position.set(boxW / 2 - rimT / 2, boxTopY + rimH / 2, 0);
    enclosureGroup.add(rimRight);

    // Black weatherstrip edging around top lip (visible in Appendix A photo 2)
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, boxD + 0.01), darkRubberMat);
      strip.position.set(side * (boxW / 2 + 0.009), boxTopY + 0.006, 0);
      enclosureGroup.add(strip);
    }

    // Aluminum corner L-trim strips (offset cleanly outside wall faces)
    const cornerGeo = new THREE.BoxGeometry(0.044, boxH + 0.004, 0.044);
    for (const cx of [-boxW / 2 - 0.004, boxW / 2 + 0.004]) {
      for (const cz of [-boxD / 2 - 0.004, boxD / 2 + 0.004]) {
        const corner = new THREE.Mesh(cornerGeo, aluminumMat);
        corner.position.set(cx, boxMidY, cz);
        enclosureGroup.add(corner);
      }
    }

    // Two horizontal red dual rocker switches / latches on front face + rear red latch (matching Appendix A!)
    const addDualRockerSwitch = (x: number, y: number, z: number) => {
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 0.024), darkRubberMat);
      bezel.position.set(x, y, z);
      enclosureGroup.add(bezel);
      for (const dy of [-0.015, 0.015]) {
        const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.022, 0.026), redSwitchMat);
        rocker.position.set(x, y + dy, z + 0.008);
        enclosureGroup.add(rocker);
      }
    };
    addDualRockerSwitch(-0.24, 1.16, boxD / 2 + 0.012);
    addDualRockerSwitch(0.24, 1.16, boxD / 2 + 0.012);
    addDualRockerSwitch(0.0, 1.16, -(boxD / 2 + 0.012));

    // Two horizontal 80mm cooling fans facing UP flanking the central charge controller (matching Appendix A photo 2!)
    const fanRotors: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const fx = side * 0.255;
      const fy = 0.95;
      const fz = 0.16;

      const fanFrame = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.055, 0.21), darkRubberMat);
      fanFrame.position.set(fx, fy, fz);
      enclosureGroup.add(fanFrame);

      // Concentric silver wire finger-guard rings on top of each fan
      for (const r of [0.032, 0.062, 0.09]) {
        const wireRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0045, 8, 24), stainlessMat);
        wireRing.rotation.x = Math.PI / 2;
        wireRing.position.set(fx, fy + 0.032, fz);
        enclosureGroup.add(wireRing);
      }
      for (const ang of [0, Math.PI / 2]) {
        const wireCross = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.19, 8), stainlessMat);
        wireCross.rotation.z = Math.PI / 2;
        wireCross.rotation.y = ang;
        wireCross.position.set(fx, fy + 0.032, fz);
        enclosureGroup.add(wireCross);
      }

      const rotor = new THREE.Group();
      rotor.position.set(fx, fy + 0.006, fz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14), darkRubberMat);
      rotor.add(hub);
      for (let b = 0; b < 7; b++) {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.072, 0.008, 0.024),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }),
        );
        const angle = (b / 7) * Math.PI * 2;
        blade.position.set(Math.cos(angle) * 0.052, 0, Math.sin(angle) * 0.052);
        blade.rotation.y = -angle;
        blade.rotation.x = 0.35;
        rotor.add(blade);
      }
      enclosureGroup.add(rotor);
      fanRotors.push(rotor);
    }

    // Tag only the outer enclosure meshes (before child groups are tagged individually)
    enclosureGroup.children.forEach((child) => {
      if (
        child !== controllersGroup &&
        child !== lcdGroup &&
        child !== powerGroup &&
        child !== gpsGroup &&
        child !== lidPivot
      ) {
        tagGroup(child, "enclosure");
      }
    });

    // ---------------------------------------------------------
    // 4. INTERNAL ELECTRONICS (MATCHING APPENDIX A PHOTO 2!)
    // ---------------------------------------------------------
    // 4a. ESP32 + Arduino Nano (rear-left interior bay behind the charge controller)
    const mcuDeck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.016, 0.26), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 }));
    mcuDeck.position.set(-0.18, 0.785, -0.15);
    controllersGroup.add(mcuDeck);

    // ESP32 board
    const espPcb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.22), pcbDarkMat);
    espPcb.position.set(-0.25, 0.805, -0.15);
    controllersGroup.add(espPcb);
    const espCan = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.095), stainlessMat);
    espCan.position.set(-0.25, 0.824, -0.2);
    controllersGroup.add(espCan);
    const espLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.8 }),
    );
    espLed.position.set(-0.22, 0.822, -0.07);
    controllersGroup.add(espLed);

    // Arduino Nano board
    const nanoPcb = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.018, 0.2), pcbBlueMat);
    nanoPcb.position.set(-0.09, 0.805, -0.15);
    controllersGroup.add(nanoPcb);
    const nanoChip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.016, 0.04), darkRubberMat);
    nanoChip.rotation.y = Math.PI / 4;
    nanoChip.position.set(-0.09, 0.822, -0.16);
    controllersGroup.add(nanoChip);
    const nanoLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.6 }),
    );
    nanoLed.position.set(-0.09, 0.822, -0.08);
    controllersGroup.add(nanoLed);

    tagGroup(controllersGroup, "controllers");

    // 4b. 20x4 I2C LCD Module (white mounting plate flush at top-left corner of rim, facing UP — matching Photo 2!)
    const lcdMount = new THREE.Group();
    lcdMount.position.set(-0.22, boxTopY + 0.022, -0.31);
    const lcdPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.018, 0.18), enclosureWhiteMat);
    lcdMount.add(lcdPlate);
    const lcdBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.115), darkRubberMat);
    lcdBezel.position.set(-0.02, 0.008, 0);
    lcdMount.add(lcdBezel);
    const lcdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.092), lcdScreenMat);
    lcdFace.rotation.x = -Math.PI / 2;
    lcdFace.position.set(-0.02, 0.022, 0);
    lcdMount.add(lcdFace);
    const lcdDot = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), darkRubberMat);
    lcdDot.position.set(0.145, 0.008, -0.045);
    lcdMount.add(lcdDot);
    lcdGroup.add(lcdMount);
    tagGroup(lcdGroup, "lcd-display");

    // 4c. Power System: 12V Battery (inside enclosure floor), Blue Solar Charge Controller (CENTER facing UP), 3-Ch Relay, LM2596, Terminal Block
    // 12V Battery mounted inside the enclosure bay beneath the charge controller
    const batteryBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.22), batteryBlackMat);
    batteryBody.position.set(0, 0.83, 0.14);
    powerGroup.add(batteryBody);
    const batteryLabel = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.08, 0.006),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
    );
    batteryLabel.position.set(0, 0.83, 0.253);
    powerGroup.add(batteryLabel);
    const posTerm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.032), redSwitchMat);
    posTerm.position.set(-0.11, 0.924, 0.2);
    powerGroup.add(posTerm);
    const negTerm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.032), aluminumMat);
    negTerm.position.set(0.11, 0.924, 0.2);
    powerGroup.add(negTerm);

    // Blue PWM Solar Charge Controller RIGHT IN THE CENTER facing UP between the two 80mm fans (Photo 2!)
    const chargeBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.18), darkRubberMat);
    chargeBase.position.set(0.0, 0.94, 0.14);
    powerGroup.add(chargeBase);
    const chargeFace = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.16), pcbBlueMat);
    chargeFace.position.set(0.0, 0.975, 0.14);
    powerGroup.add(chargeFace);
    const chargeLcd = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.008, 0.065),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25 }),
    );
    chargeLcd.position.set(0.0, 0.989, 0.115);
    powerGroup.add(chargeLcd);
    // 3 small control buttons under charge controller LCD
    for (const bx of [-0.045, 0, 0.045]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 10), darkRubberMat);
      btn.position.set(bx, 0.989, 0.175);
      powerGroup.add(btn);
    }

    // 3-Channel Blue Relay Module (rear-right bay)
    const relayPcb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.17), pcbBlueMat);
    relayPcb.position.set(0.2, 0.79, -0.15);
    powerGroup.add(relayPcb);
    for (let i = 0; i < 3; i++) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.068, 0.08), relayBlueMat);
      cube.position.set(0.13 + i * 0.07, 0.832, -0.15);
      powerGroup.add(cube);
    }

    // LM2596 Voltage Regulators (x2) + Terminal Block (rear edge)
    for (let i = 0; i < 2; i++) {
      const regPcb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.075), pcbBlueMat);
      regPcb.position.set(0.25, 0.79, -0.3 + i * 0.0);
      if (i === 1) regPcb.position.set(0.11, 0.79, -0.3);
      powerGroup.add(regPcb);
      const inductor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), darkRubberMat);
      inductor.position.set(regPcb.position.x - 0.018, 0.81, -0.3);
      powerGroup.add(inductor);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.034, 12), aluminumMat);
      cap.position.set(regPcb.position.x + 0.024, 0.812, -0.3);
      powerGroup.add(cap);
    }

    // Screw Terminal Block
    const termBlock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.042, 0.055), darkRubberMat);
    termBlock.position.set(-0.02, 0.8, -0.33);
    powerGroup.add(termBlock);
    for (let s = 0; s < 5; s++) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 8), copperMat);
      screw.position.set(-0.1 + s * 0.04, 0.824, -0.33);
      powerGroup.add(screw);
    }

    tagGroup(powerGroup, "power-system");

    // ---------------------------------------------------------
    // 5. NEO-6M GPS MODULE & PUCK ANTENNA (FRONT-CENTER RIM, HIDDEN UNDER SOLAR LID — PHOTO 2!)
    // ---------------------------------------------------------
    const gpsPuck = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.036, 0.105), darkRubberMat);
    gpsPuck.position.set(0.0, boxTopY + 0.026, boxD / 2 - 0.055);
    gpsGroup.add(gpsPuck);

    const gpsCeramic = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.01, 0.072),
      new THREE.MeshStandardMaterial({ color: 0xe7d6b8, roughness: 0.4 }),
    );
    gpsCeramic.position.set(0.0, boxTopY + 0.048, boxD / 2 - 0.055);
    gpsGroup.add(gpsCeramic);

    const gpsBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.7 }),
    );
    gpsBeacon.position.set(0.0, boxTopY + 0.058, boxD / 2 - 0.055);
    gpsGroup.add(gpsBeacon);

    tagGroup(gpsGroup, "gps-antenna");

    // ---------------------------------------------------------
    // 6. TWIN 200W SOLAR PANELS ON HINGED TOP LID
    // ---------------------------------------------------------
    // Positioned relative to lidPivot (0, 1.33, -0.52)
    const panelW = 0.72;
    const panelD = 1.12;
    const panelH = 0.048;

    // Hinge knuckles along rear edge
    for (const hx of [-0.36, 0.36]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12), stainlessMat);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(hx, 0, 0);
      solarLidGroup.add(hinge);
    }

    // Two side-by-side panels with slim gap between them (matches Appendix A bottom photo!)
    for (const side of [-1, 1]) {
      const px = side * (panelW / 2 + 0.025);
      const pz = panelD / 2;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(panelW, panelH, panelD), aluminumMat);
      frame.position.set(px, 0.04, pz);
      frame.castShadow = true;
      frame.receiveShadow = true;
      solarLidGroup.add(frame);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(panelW - 0.07, panelD - 0.07), solarFaceMat);
      glass.rotation.x = -Math.PI / 2;
      glass.position.set(px, 0.04 + panelH / 2 + 0.002, pz);
      solarLidGroup.add(glass);

      // White Tedlar backsheet + junction box underneath (visible when lid opens!)
      const backsheet = new THREE.Mesh(new THREE.PlaneGeometry(panelW - 0.07, panelD - 0.07), enclosureWhiteMat);
      backsheet.rotation.x = Math.PI / 2;
      backsheet.position.set(px, 0.04 - panelH / 2 - 0.002, pz);
      solarLidGroup.add(backsheet);

      const jbox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.16), darkRubberMat);
      jbox.position.set(px, 0.04 - panelH / 2 - 0.018, pz - 0.24);
      solarLidGroup.add(jbox);
    }

    // Cross rail linking both panels cleanly
    const lidBridge = new THREE.Mesh(new THREE.BoxGeometry(panelW * 2 + 0.08, 0.028, 0.06), aluminumMat);
    lidBridge.position.set(0, 0.012, panelD * 0.22);
    solarLidGroup.add(lidBridge);
    const lidBridge2 = lidBridge.clone();
    lidBridge2.position.set(0, 0.012, panelD * 0.8);
    solarLidGroup.add(lidBridge2);

    tagGroup(solarLidGroup, "solar-panels");

    // ---------------------------------------------------------
    // 7. FIVE WATER QUALITY SENSOR PROBES LINED UP HORIZONTALLY IN THE CENTER (PHOTO 1!)
    // ---------------------------------------------------------
    const sensorBarZ = 0.88;
    const addProbeCollar = (group: THREE.Group, x: number) => {
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.068), darkRubberMat);
      collar.position.set(x, 0.23, sensorBarZ);
      group.add(collar);
    };

    // 7a. SEN0237-A Dissolved Oxygen Probe (x = -0.32)
    addProbeCollar(probeDoGroup, -0.32);
    const doBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 20), darkRubberMat);
    doBody.position.set(-0.32, 0.04, sensorBarZ);
    probeDoGroup.add(doBody);
    const doBand = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.045, 20), stainlessMat);
    doBand.position.set(-0.32, 0.16, sensorBarZ);
    probeDoGroup.add(doBand);
    const doMembrane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.022, 0.065, 20),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.25, metalness: 0.1 }),
    );
    doMembrane.position.set(-0.32, -0.15, sensorBarZ);
    probeDoGroup.add(doMembrane);
    tagGroup(probeDoGroup, "probe-do");

    // 7b. pH-4502C Glass Electrode Probe (x = -0.16) & Analog TDS Probe (x = 0.0)
    addProbeCollar(probePhTdsGroup, -0.16);
    const phBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.36, 18),
      new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.35 }),
    );
    phBody.position.set(-0.16, 0.03, sensorBarZ);
    probePhTdsGroup.add(phBody);
    const phBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.021, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.88 }),
    );
    phBulb.position.set(-0.16, -0.16, sensorBarZ);
    probePhTdsGroup.add(phBulb);

    addProbeCollar(probePhTdsGroup, 0.0);
    const tdsBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.29, 18), enclosureWhiteMat);
    tdsBody.position.set(0.0, 0.06, sensorBarZ);
    probePhTdsGroup.add(tdsBody);
    for (const ex of [-0.008, 0.008]) {
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.075, 10), stainlessMat);
      prong.position.set(0.0 + ex, -0.11, sensorBarZ);
      probePhTdsGroup.add(prong);
    }
    tagGroup(probePhTdsGroup, "probe-ph-tds");

    // 7c. DS18B20 Waterproof Temperature Probe (x = +0.16) & SEN0189 Optical Turbidity Sensor (x = +0.32)
    addProbeCollar(probeTempTurGroup, 0.16);
    const tempCable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 14), darkRubberMat);
    tempCable.position.set(0.16, 0.12, sensorBarZ);
    probeTempTurGroup.add(tempCable);
    const tempTip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 16), stainlessMat);
    tempTip.position.set(0.16, -0.05, sensorBarZ);
    probeTempTurGroup.add(tempTip);

    addProbeCollar(probeTempTurGroup, 0.32);
    const turHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.11, 18),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4 }),
    );
    turHead.position.set(0.32, 0.14, sensorBarZ);
    probeTempTurGroup.add(turHead);
    for (const fx of [-0.02, 0.02]) {
      const forkProng = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.13, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38 }),
      );
      forkProng.position.set(0.32 + fx, 0.02, sensorBarZ);
      probeTempTurGroup.add(forkProng);
    }
    tagGroup(probeTempTurGroup, "probe-temp-tur");

    // ---------------------------------------------------------
    // 8. ANIMATED TRANSLUCENT SAMPALOC LAKE WATER SURFACE
    // ---------------------------------------------------------
    const waterGeo = new THREE.CircleGeometry(4.4, 56);
    waterGeo.rotateX(-Math.PI / 2);
    const waterPosAttr = waterGeo.attributes.position as THREE.BufferAttribute;
    const waterBaseY = new Float32Array(waterPosAttr.count);
    for (let i = 0; i < waterPosAttr.count; i++) {
      waterBaseY[i] = waterPosAttr.getY(i);
    }
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.18,
      roughness: 0.15,
      metalness: 0.08,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.02;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    // Soft studio shadow catcher disc below when water is hidden
    const floorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.ShadowMaterial({ opacity: 0.12 }),
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -0.48;
    floorDisc.receiveShadow = true;
    scene.add(floorDisc);

    // ---------------------------------------------------------
    // RAYCASTING & TACTILE HOVER HIGHLIGHT
    // ---------------------------------------------------------
    const partMaterials = new Map<
      PrototypePartId,
      { mat: THREE.MeshStandardMaterial; baseEmissive: number; baseIntensity: number }[]
    >();
    buoyRoot.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const partId = child.userData?.partId as PrototypePartId | undefined;
      if (!partId || !(child.material instanceof THREE.MeshStandardMaterial)) return;
      const cloned = child.material.clone();
      child.material = cloned;
      const entry = {
        mat: cloned,
        baseEmissive: cloned.emissive.getHex(),
        baseIntensity: cloned.emissiveIntensity,
      };
      const list = partMaterials.get(partId);
      if (list) list.push(entry);
      else partMaterials.set(partId, [entry]);
    });

    const setPartHoverGlow = (partId: PrototypePartId | null, active: boolean) => {
      if (!partId) return;
      const list = partMaterials.get(partId);
      if (!list) return;
      for (const { mat, baseEmissive, baseIntensity } of list) {
        if (active) {
          if (baseIntensity < 0.8) {
            mat.emissive.setHex(0xff7a2f);
            mat.emissiveIntensity = Math.max(baseIntensity, 0.2);
          }
        } else {
          mat.emissive.setHex(baseEmissive);
          mat.emissiveIntensity = baseIntensity;
        }
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let currentHovered: PrototypePartId | null = null;

    const getHitPart = (event: PointerEvent): PrototypePartId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(buoyRoot.children, true);
      for (const hit of hits) {
        const partId = hit.object.userData?.partId as PrototypePartId | undefined;
        if (partId) return partId;
      }
      return null;
    };

    const handlePointerMove = (event: PointerEvent) => {
      const part = getHitPart(event);
      if (part !== currentHovered) {
        setPartHoverGlow(currentHovered, false);
        currentHovered = part;
        setPartHoverGlow(currentHovered, true);
        setHoveredPart(part);
        renderer.domElement.style.cursor = part ? "pointer" : "grab";
      }
    };

    const handlePointerLeave = () => {
      if (currentHovered) {
        setPartHoverGlow(currentHovered, false);
        currentHovered = null;
        setHoveredPart(null);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      pointerDownPos = { x: event.clientX, y: event.clientY };
    };

    const handlePointerUp = (event: PointerEvent) => {
      const dx = event.clientX - pointerDownPos.x;
      const dy = event.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // drag orbit, not click
      const part = getHitPart(event);
      if (part) {
        onSelectRef.current(part);
      }
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerleave", handlePointerLeave);
    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    // Responsive resizing
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // ---------------------------------------------------------
    // ANIMATION LOOP
    // ---------------------------------------------------------
    let rafId = 0;
    let lidAngle = 0;
    let explodeT = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;

      // Smooth lid hinge animation
      const targetLid = st.lidOpen ? -1.32 : 0;
      lidAngle += (targetLid - lidAngle) * Math.min(1, dt * 7);
      lidPivot.rotation.x = lidAngle;

      // Smooth exploded-view animation
      const targetExplode = st.exploded ? 1 : 0;
      explodeT += (targetExplode - explodeT) * Math.min(1, dt * 6);

      solarLidGroup.position.y = explodeT * 0.72;
      enclosureGroup.position.y = explodeT * 0.62;
      lcdGroup.position.y = explodeT * 0.34;
      controllersGroup.position.y = explodeT * 0.16;
      powerGroup.position.y = explodeT * 0.14;
      gpsGroup.position.set(0, explodeT * 0.26, 0);
      pontoonGroup.position.y = explodeT * -0.05;
      drumGroup.position.y = explodeT * -0.18;
      probeDoGroup.position.set(0, explodeT * -0.32, explodeT * 0.25);
      probePhTdsGroup.position.set(0, explodeT * -0.36, explodeT * 0.35);
      probeTempTurGroup.position.set(0, explodeT * -0.32, explodeT * 0.45);

      // Gentle lake buoyancy & animated water ripples
      waterMesh.visible = st.showWater;
      if (st.showWater && !reducedMotion) {
        const bobScale = 1 - explodeT * 0.85;
        buoyRoot.position.y = Math.sin(elapsed * 1.45) * 0.035 * bobScale;
        buoyRoot.rotation.z = Math.sin(elapsed * 1.1) * 0.016 * bobScale;
        buoyRoot.rotation.x = Math.cos(elapsed * 0.9) * 0.012 * bobScale;

        for (let i = 0; i < waterPosAttr.count; i++) {
          const wx = waterPosAttr.getX(i);
          const wz = waterPosAttr.getZ(i);
          const wave = Math.sin(wx * 1.4 + elapsed * 1.7) * 0.022 + Math.cos(wz * 1.25 + elapsed * 1.3) * 0.018;
          waterPosAttr.setY(i, waterBaseY[i] + wave);
        }
        waterPosAttr.needsUpdate = true;
      } else {
        buoyRoot.position.y += (0 - buoyRoot.position.y) * Math.min(1, dt * 6);
        buoyRoot.rotation.z += (0 - buoyRoot.rotation.z) * Math.min(1, dt * 6);
        buoyRoot.rotation.x += (0 - buoyRoot.rotation.x) * Math.min(1, dt * 6);
      }

      // Spin horizontal 80mm cooling fans around vertical Y axis
      if (!reducedMotion) {
        fanRotors.forEach((r) => {
          r.rotation.y += dt * 7.5;
        });
      }

      // Smooth camera preset / part focus glide
      if (cameraGoalRef.current) {
        camera.position.lerp(cameraGoalRef.current.pos, Math.min(1, dt * 5.2));
        controls.target.lerp(cameraGoalRef.current.target, Math.min(1, dt * 5.2));
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.04 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.04
        ) {
          cameraGoalRef.current = null;
        }
      }

      controls.autoRotate = st.autoRotate && !cameraGoalRef.current;
      controls.autoRotateSpeed = 0.85;
      controls.update();

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener("start", cancelGoalOnUserInput);
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerleave", handlePointerLeave);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      solarTex.dispose();
      lcdTex.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hoveredSpec = hoveredPart ? getPrototypePart(hoveredPart) : null;

  return (
    <div className="proto-stage">
      <div className="proto-stage-top">
        <div className="proto-presets" role="group" aria-label="Camera views">
          {PROTOTYPE_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="proto-chip-btn"
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <span className="proto-hint">Drag to rotate · Scroll to zoom</span>
      </div>

      <div className="proto-canvas-shell">
        {webglError ? (
          <div className="proto-fallback" role="status">
            <p>{webglError}</p>
            <small>Use the component list to inspect all prototype subsystems and pin assignments.</small>
          </div>
        ) : (
          <div
            ref={mountRef}
            className="proto-canvas-mount"
            role="img"
            aria-label="Interactive 3D model of the Sampaloc Lake IoT water quality monitoring buoy prototype"
          />
        )}

        {hoveredSpec ? (
          <div className="proto-hover-badge" aria-live="polite">
            <span className="proto-hover-dot" style={{ background: hoveredSpec.accent }} />
            <span>{hoveredSpec.shortName}</span>
            <small>{hoveredSpec.category}</small>
          </div>
        ) : null}

        <div className="proto-toolbar" role="group" aria-label="3D prototype controls">
          <button
            type="button"
            className={`proto-tool-btn${lidOpen ? " active" : ""}`}
            aria-pressed={lidOpen}
            onClick={() => setLidOpen((v) => !v)}
          >
            {lidOpen ? "Close solar lid" : "Open solar lid"}
          </button>
          <button
            type="button"
            className={`proto-tool-btn${exploded ? " active" : ""}`}
            aria-pressed={exploded}
            onClick={() => {
              setExploded((v) => {
                const next = !v;
                if (next) setLidOpen(true);
                return next;
              });
            }}
          >
            {exploded ? "Assemble view" : "Exploded view"}
          </button>
          <button
            type="button"
            className={`proto-tool-btn${showWater ? " active" : ""}`}
            aria-pressed={showWater}
            onClick={() => setShowWater((v) => !v)}
          >
            {showWater ? "Hide lake water" : "Show lake water"}
          </button>
          <button
            type="button"
            className={`proto-tool-btn${autoRotate ? " active" : ""}`}
            aria-pressed={autoRotate}
            onClick={() => setAutoRotate((v) => !v)}
          >
            {autoRotate ? "Pause spin" : "Auto spin"}
          </button>
        </div>
      </div>
    </div>
  );
}
