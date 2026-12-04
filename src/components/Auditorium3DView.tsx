"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import {
  CSS3DObject,
  CSS3DRenderer,
} from "three/examples/jsm/renderers/CSS3DRenderer.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  formatCurrency,
  formatSeatCode,
  getRowLetters,
  parseVipRows,
} from "@/lib/seats";
import {
  SCREEN_Z,
  clampLookAngles,
  clampZoomFov,
  computeCenterAisleX,
  computeDefaultCameraFov,
  computeRoomDimensions,
  computeScreenDimensions,
  computeSeatCameraPosition,
  computeSeatGridPosition,
  computeSeatLookDirection,
  computeSeatViewStats,
  getSeatSpacing,
  parseSeatCodeSafe,
  sortSeatCodes,
} from "@/lib/seatView";

export type Auditorium3DProps = {
  open: boolean;
  onClose: () => void;
  onConfirmSeats?: () => void;
  orderTotalCents?: number;
  movieTitle: string;
  backdropUrl?: string | null;
  trailerKey?: string | null;
  videoUrl?: string | null;
  hallName: string;
  screenType: string;
  rowsCount: number;
  colsCount: number;
  vipRows: string;
  basePriceCents: number;
  vipPriceCents: number;
  occupiedSeats: Set<string>;
  selectedSeats: string[];
  initialSeatCode: string;
  onToggleSeat: (seatCode: string) => void;
};

type RoomTheme = {
  isLounge: boolean;
  isClassic: boolean;
  curtainBaseHex: string;
  curtainMidHex: string;
  curtainHighlightHex: string;
  floorColor: number;
  groundTint: number;
  accentLight: number;
  accentHex: string;
  riserStripColor: number;
  seatColor: number;
  vipSeatColor: number;
};

let rectAreaLibReady = false;

function getRoomTheme(screenType: string, hallName: string): RoomTheme {
  const lower = `${screenType} ${hallName}`.toLowerCase();
  const isLounge =
    screenType === "Lounge Recliners" ||
    screenType === "Director's Cut" ||
    lower.includes("lounge");
  const isClassic =
    screenType === "Classic" ||
    lower.includes("classic") ||
    lower.includes("velvet");
  const isImax =
    screenType === "IMAX" ||
    screenType === "Infinity Vision" ||
    lower.includes("imax") ||
    lower.includes("infinity");

  if (isLounge) {
    return {
      isLounge: true,
      isClassic: false,
      curtainBaseHex: "#10091c",
      curtainMidHex: "#1c1030",
      curtainHighlightHex: "#2d1a4d",
      floorColor: 0x07050c,
      groundTint: 0x1a102b,
      accentLight: 0xa855f7,
      accentHex: "#a855f7",
      riserStripColor: 0x9333ea,
      seatColor: 0x3e2a5e,
      vipSeatColor: 0x52387a,
    };
  }
  if (isClassic) {
    return {
      isLounge: false,
      isClassic: true,
      curtainBaseHex: "#150408",
      curtainMidHex: "#2c0810",
      curtainHighlightHex: "#44101b",
      floorColor: 0x070507,
      groundTint: 0x1e090d,
      accentLight: 0xef4444,
      accentHex: "#f59e0b",
      riserStripColor: 0xb45309,
      seatColor: 0x8a1e28,
      vipSeatColor: 0xa62632,
    };
  }
  if (isImax) {
    return {
      isLounge: false,
      isClassic: false,
      curtainBaseHex: "#120509",
      curtainMidHex: "#260a12",
      curtainHighlightHex: "#3c121e",
      floorColor: 0x06080d,
      groundTint: 0x0d1524,
      accentLight: 0x38bdf8,
      accentHex: "#38bdf8",
      riserStripColor: 0x0284c7,
      seatColor: 0x283650,
      vipSeatColor: 0x35486b,
    };
  }
  // 4DX & Standard default
  return {
    isLounge: false,
    isClassic: false,
    curtainBaseHex: "#140409",
    curtainMidHex: "#2b0912",
    curtainHighlightHex: "#42111d",
    floorColor: 0x06080d,
    groundTint: 0x0c1a1e,
    accentLight: 0x14b8a6,
    accentHex: "#2dd4bf",
    riserStripColor: 0x0f766e,
    seatColor: 0x26344d,
    vipSeatColor: 0x334666,
  };
}

function createFabricNoiseTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const imgData = ctx.createImageData(128, 128);
    const data = imgData.data;
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const idx = (y * 128 + x) * 4;
        const weave = ((x & 1) ^ (y & 1)) ? 10 : -8;
        const grain = ((x * 37 + y * 91) % 19) - 9;
        const val = Math.max(200, Math.min(255, 232 + weave + grain));
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPleatedCurtainTexture(
  baseHex: string,
  midHex: string,
  highlightHex: string,
  repeatX: number
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 256);

    for (let x = 0; x < 512; x++) {
      const primary = Math.sin((x / 512) * Math.PI * 24);
      const secondary = Math.sin((x / 512) * Math.PI * 8 + 0.7) * 0.22;
      const intensity = Math.max(
        0,
        Math.min(1, 0.5 + 0.42 * primary + secondary)
      );

      if (intensity > 0.74) {
        ctx.fillStyle = highlightHex;
        ctx.globalAlpha = (intensity - 0.74) * 1.9;
        ctx.fillRect(x, 0, 1, 256);
      } else if (intensity > 0.34) {
        ctx.fillStyle = midHex;
        ctx.globalAlpha = (intensity - 0.34) * 1.35;
        ctx.fillRect(x, 0, 1, 256);
      } else {
        ctx.fillStyle = "#040203";
        ctx.globalAlpha = (0.34 - intensity) * 1.95;
        ctx.fillRect(x, 0, 1, 256);
      }
    }

    ctx.globalAlpha = 1;
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0, "rgba(3, 4, 7, 0.8)");
    vGrad.addColorStop(0.25, "rgba(255, 255, 255, 0.03)");
    vGrad.addColorStop(0.6, "rgba(0, 0, 0, 0.14)");
    vGrad.addColorStop(1, "rgba(3, 4, 7, 0.88)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 512, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignagePanelTexture(
  screenType: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0a0e17";
    ctx.fillRect(0, 0, 512, 320);

    const bgGrad = ctx.createLinearGradient(0, 0, 512, 320);
    bgGrad.addColorStop(0, "#101726");
    bgGrad.addColorStop(1, "#070a11");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(14, 14, 484, 292);

    ctx.save();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 22;
    ctx.strokeRect(20, 20, 472, 280);
    ctx.lineWidth = 2;
    ctx.shadowBlur = 8;
    ctx.strokeRect(30, 30, 452, 260);
    ctx.restore();

    const label = screenType.toUpperCase();
    const fontSize = label.length > 10 ? 44 : label.length > 6 ? 56 : 78;
    ctx.save();
    ctx.fillStyle = accentHex;
    ctx.font = `800 ${fontSize}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 24;
    ctx.fillText(label, 256, 162);
    ctx.fillStyle = "#e6fffb";
    ctx.shadowBlur = 6;
    ctx.fillText(label, 256, 162);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 160);
    const grad = ctx.createRadialGradient(128, 80, 22, 128, 80, 120);
    grad.addColorStop(0, accentHex);
    grad.addColorStop(0.55, "rgba(20, 184, 166, 0.14)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createExitSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#062016";
    ctx.fillRect(0, 0, 256, 112);
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 100);
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 56px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#10b981";
    ctx.shadowBlur = 14;
    ctx.fillText("EXIT", 128, 58);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawCleanBackdropFallback(ctx: CanvasRenderingContext2D) {
  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, "#0c1220");
  grad.addColorStop(0.5, "#15233d");
  grad.addColorStop(1, "#090d16");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);
}

/**
 * Fix A: Individual contoured cinema chair using RoundedBoxGeometry
 * merged via BufferGeometryUtils.mergeGeometries for single-draw-call instancing.
 */
function createRoundedChairGeometry(isLounge: boolean): THREE.BufferGeometry {
  const seatW = isLounge ? 0.72 : 0.55;
  const seatD = isLounge ? 0.64 : 0.48;
  const backH = isLounge ? 0.68 : 0.64;
  const armW = isLounge ? 0.095 : 0.07;

  const baseCushion = new RoundedBoxGeometry(seatW, 0.19, seatD, 2, 0.04);
  baseCushion.translate(0, 0.34, 0.0);

  const backrest = new RoundedBoxGeometry(seatW * 0.96, backH, 0.14, 2, 0.045);
  backrest.rotateX(-0.08);
  backrest.translate(0, 0.42 + backH / 2, seatD / 2 - 0.03);

  const headrest = new RoundedBoxGeometry(seatW * 0.74, 0.21, 0.15, 3, 0.055);
  headrest.translate(0, 0.42 + backH + 0.09, seatD / 2 - 0.01);

  const leftArm = new RoundedBoxGeometry(armW, 0.27, seatD * 0.86, 2, 0.025);
  leftArm.translate(-seatW / 2 - armW / 2 + 0.01, 0.46, 0.02);

  const rightArm = new RoundedBoxGeometry(armW, 0.27, seatD * 0.86, 2, 0.025);
  rightArm.translate(seatW / 2 + armW / 2 - 0.01, 0.46, 0.02);

  const parts: THREE.BufferGeometry[] = [
    baseCushion,
    backrest,
    headrest,
    leftArm,
    rightArm,
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    return new RoundedBoxGeometry(seatW, 0.95, seatD, 2, 0.05);
  }
  merged.computeVertexNormals();
  return merged;
}

export function Auditorium3DView({
  open,
  onClose,
  onConfirmSeats,
  orderTotalCents,
  movieTitle,
  backdropUrl,
  trailerKey,
  videoUrl,
  hallName,
  screenType,
  rowsCount,
  colsCount,
  vipRows,
  basePriceCents,
  vipPriceCents,
  occupiedSeats,
  selectedSeats,
  initialSeatCode,
  onToggleSeat,
}: Auditorium3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const cssMountRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const screenMeshRef = useRef<THREE.Mesh | null>(null);
  const screenPosterMatRef = useRef<THREE.Material | null>(null);
  const screenHoleMatRef = useRef<THREE.Material | null>(null);
  const seatInstancedRef = useRef<THREE.InstancedMesh | null>(null);
  const seatCodesRef = useRef<string[]>([]);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const cssSceneRef = useRef<THREE.Scene | null>(null);
  const cssObjRef = useRef<CSS3DObject | null>(null);
  const isPausedRef = useRef(false);

  const [activeSeat, setActiveSeat] = useState(initialSeatCode);
  const [panelOpen, setPanelOpen] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [trailerFailed, setTrailerFailed] = useState(false);
  const [soundVolume, setSoundVolume] = useState(80);

  const vipSet = useMemo(() => parseVipRows(vipRows), [vipRows]);
  const parsed = useMemo(
    () => parseSeatCodeSafe(activeSeat, colsCount),
    [activeSeat, colsCount]
  );
  const isVip = vipSet.has(parsed.rowLetter);
  const isSelected = selectedSeats.includes(activeSeat);
  const isOccupied = occupiedSeats.has(activeSeat);
  const seatPrice = isVip ? vipPriceCents : basePriceCents;

  const stats = useMemo(
    () =>
      computeSeatViewStats(activeSeat, rowsCount, colsCount, screenType, isVip),
    [activeSeat, rowsCount, colsCount, screenType, isVip]
  );

  const sortedChips = useMemo(() => {
    const ordered = sortSeatCodes(selectedSeats);
    return ordered.length > 0 ? ordered : [activeSeat];
  }, [selectedSeats, activeSeat]);

  const computedTotalCents = useMemo(() => {
    if (typeof orderTotalCents === "number") return orderTotalCents;
    return selectedSeats.reduce((sum, code) => {
      const row = code.charAt(0).toUpperCase();
      return sum + (vipSet.has(row) ? vipPriceCents : basePriceCents);
    }, 0);
  }, [orderTotalCents, selectedSeats, vipSet, vipPriceCents, basePriceCents]);

  const targetCameraRef = useRef(
    computeSeatCameraPosition(initialSeatCode, colsCount, screenType)
  );
  const lookAnglesRef = useRef({ yawRad: 0, pitchRad: 0 });
  const targetFovRef = useRef(56);

  const hasDirectVideo = Boolean(videoUrl);
  const hasActiveTrailer = (hasDirectVideo || Boolean(trailerKey)) && !trailerFailed;

  const sendYouTubeCommand = useCallback(
    (func: string, args: unknown[] = []) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(
        JSON.stringify({ event: "command", func, args }),
        "*"
      );
    },
    []
  );

  const computeSeatDefaultFov = useCallback(
    (seatCode: string) => {
      const camPos = computeSeatCameraPosition(seatCode, colsCount, screenType);
      const { roomWidth } = computeRoomDimensions(
        rowsCount,
        colsCount,
        screenType
      );
      const screenDims = computeScreenDimensions(roomWidth, screenType);
      const aspect = cameraRef.current?.aspect ?? 16 / 9;
      return computeDefaultCameraFov(
        camPos.z - SCREEN_Z,
        screenDims.width,
        aspect
      );
    },
    [rowsCount, colsCount, screenType]
  );

  useEffect(() => {
    setActiveSeat(initialSeatCode);
  }, [initialSeatCode]);

  // Fix F: Collapse info panel by default on viewports under 1100px wide
  useEffect(() => {
    if (!open) {
      setIsMuted(true);
      setIsPaused(false);
      isPausedRef.current = false;
      setTrailerFailed(false);
      return;
    }
    setPanelOpen(typeof window !== "undefined" ? window.innerWidth >= 1100 : true);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    targetCameraRef.current = computeSeatCameraPosition(
      activeSeat,
      colsCount,
      screenType
    );
    lookAnglesRef.current = { yawRad: 0, pitchRad: 0 };
    targetFovRef.current = computeSeatDefaultFov(activeSeat);
    setSoundVolume(stats.defaultVolume);
  }, [activeSeat, colsCount, screenType, computeSeatDefaultFov, stats.defaultVolume]);

  useEffect(() => {
    if (!open || !hasActiveTrailer || isMuted) return;
    if (videoElRef.current) {
      videoElRef.current.volume = Math.max(0, Math.min(1, soundVolume / 100));
    } else {
      sendYouTubeCommand("setVolume", [soundVolume]);
    }
  }, [open, hasActiveTrailer, isMuted, soundVolume, sendYouTubeCommand]);

  const handleTogglePlayPause = useCallback(() => {
    if (!hasActiveTrailer) return;
    setIsPaused((prev) => {
      const next = !prev;
      isPausedRef.current = next;
      if (videoElRef.current) {
        if (next) videoElRef.current.pause();
        else void videoElRef.current.play();
      } else {
        sendYouTubeCommand(next ? "pauseVideo" : "playVideo");
      }
      return next;
    });
  }, [hasActiveTrailer, sendYouTubeCommand]);

  const handleToggleSound = useCallback(() => {
    if (!hasActiveTrailer) return;
    setIsMuted((prev) => {
      const nextMuted = !prev;
      if (videoElRef.current) {
        videoElRef.current.muted = nextMuted;
        if (!nextMuted) {
          videoElRef.current.volume = Math.max(0, Math.min(1, soundVolume / 100));
        }
      } else if (nextMuted) {
        sendYouTubeCommand("mute");
      } else {
        sendYouTubeCommand("unMute");
        sendYouTubeCommand("setVolume", [soundVolume]);
      }
      return nextMuted;
    });
  }, [hasActiveTrailer, soundVolume, sendYouTubeCommand]);

  const handleResetView = useCallback(() => {
    lookAnglesRef.current = { yawRad: 0, pitchRad: 0 };
    targetFovRef.current = computeSeatDefaultFov(activeSeat);
  }, [activeSeat, computeSeatDefaultFov]);

  useEffect(() => {
    if (!open || !trailerKey || hasDirectVideo) return;
    function onMessage(e: MessageEvent) {
      if (typeof e.data !== "string") return;
      try {
        const parsedMsg = JSON.parse(e.data) as {
          event?: string;
          info?: unknown;
        };
        if (parsedMsg.event === "onError") {
          setTrailerFailed(true);
        }
      } catch {
        // Ignore non-JSON messages from other origins
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, trailerKey, hasDirectVideo]);

  // Build & animate Three.js WebGL + CSS3D auditorium scene
  useEffect(() => {
    if (!open || !mountRef.current || !cssMountRef.current) return;
    let disposed = false;
    const container = mountRef.current;
    const cssContainer = cssMountRef.current;
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    if (!rectAreaLibReady) {
      RectAreaLightUniformsLib.init();
      rectAreaLibReady = true;
    }

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const lights: THREE.Light[] = [];

    const theme = getRoomTheme(screenType, hallName);
    const { roomWidth, roomDepth } = computeRoomDimensions(
      rowsCount,
      colsCount,
      screenType
    );
    const screenDims = computeScreenDimensions(roomWidth, screenType);
    const { rowSpacing } = getSeatSpacing(screenType);
    const ceilingY = 8.6;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x04060a, 0.011);
    const cssScene = new THREE.Scene();
    cssSceneRef.current = cssScene;

    const startTarget = targetCameraRef.current;
    const defaultFov = computeDefaultCameraFov(
      startTarget.z - SCREEN_Z,
      screenDims.width,
      width / height
    );
    targetFovRef.current = defaultFov;

    const camera = new THREE.PerspectiveCamera(
      defaultFov,
      width / height,
      0.1,
      100
    );
    camera.up.set(0, 1, 0);
    camera.position.set(
      startTarget.x * 0.45,
      Math.min(ceilingY - 1.4, startTarget.y + 0.95),
      Math.min(roomDepth - 2.4, startTarget.z + 2.0)
    );
    cameraRef.current = camera;

    const CSS_SCALE = 100;
    const cssCamera = new THREE.PerspectiveCamera(
      defaultFov,
      width / height,
      0.1 * CSS_SCALE,
      100 * CSS_SCALE
    );
    cssCamera.up.set(0, 1, 0);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x05070c, 0);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const cssRenderer = new CSS3DRenderer();
    cssRenderer.setSize(width, height);
    cssRenderer.domElement.style.position = "absolute";
    cssRenderer.domElement.style.inset = "0";
    cssRenderer.domElement.style.pointerEvents = "none";
    cssContainer.innerHTML = "";
    cssContainer.appendChild(cssRenderer.domElement);

    // Fix D: Lighting & contrast
    const hemiLight = new THREE.HemisphereLight(0x64748b, theme.groundTint, 0.46);
    scene.add(hemiLight);
    lights.push(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xcbd5e1, 0.24);
    scene.add(ambientLight);
    lights.push(ambientLight);

    // Cool-white screen spill RectAreaLight that softly flickers while trailer plays
    const baseSpillIntensity = 3.2;
    const screenSpillLight = new THREE.RectAreaLight(
      0xdbeafe,
      baseSpillIntensity,
      screenDims.width * 0.85,
      screenDims.height * 0.85
    );
    screenSpillLight.position.set(0, screenDims.centerY, screenDims.z + 0.4);
    screenSpillLight.lookAt(0, 2.2, 12.0);
    scene.add(screenSpillLight);
    lights.push(screenSpillLight);

    // Rim light from screen direction so seat silhouettes separate cleanly from floor
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rimLight.position.set(0, 5.2, -1.6);
    scene.add(rimLight);
    lights.push(rimLight);

    // Low-intensity point lights at ceiling strips & side walls
    const wallLightPositions: [number, number, number, number, number][] = [
      [-roomWidth / 2 + 1.4, screenDims.centerY, 2.2, theme.accentLight, 1.35],
      [roomWidth / 2 - 1.4, screenDims.centerY, 2.2, theme.accentLight, 1.35],
      [-roomWidth / 2 + 1.5, ceilingY - 0.8, roomDepth * 0.45, 0x94a3b8, 0.55],
      [roomWidth / 2 - 1.5, ceilingY - 0.8, roomDepth * 0.45, 0x94a3b8, 0.55],
      [-roomWidth / 2 + 1.2, 3.6, 8.2, 0xfbbf24, 0.45],
      [roomWidth / 2 - 1.2, 3.6, 8.2, 0xfbbf24, 0.45],
    ];
    for (const [lx, ly, lz, color, intensity] of wallLightPositions) {
      const pt = new THREE.PointLight(color, intensity, 16);
      pt.position.set(lx, ly, lz);
      scene.add(pt);
      lights.push(pt);
    }

    // Base floor
    const baseFloorGeo = new THREE.PlaneGeometry(roomWidth, roomDepth);
    const baseFloorMat = new THREE.MeshStandardMaterial({
      color: theme.floorColor,
      roughness: 0.94,
    });
    geometries.push(baseFloorGeo);
    materials.push(baseFloorMat);
    const baseFloor = new THREE.Mesh(baseFloorGeo, baseFloorMat);
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.set(0, 0, roomDepth / 2 - 3);
    scene.add(baseFloor);

    // Darker pleated curtain side walls so walls recede behind seats
    const curtainTex = createPleatedCurtainTexture(
      theme.curtainBaseHex,
      theme.curtainMidHex,
      theme.curtainHighlightHex,
      Math.max(4, Math.round(roomDepth / 3.6))
    );
    textures.push(curtainTex);
    const wallGeo = new THREE.BoxGeometry(0.3, ceilingY, roomDepth);
    const wallMat = new THREE.MeshStandardMaterial({
      map: curtainTex,
      roughness: 0.9,
    });
    geometries.push(wallGeo);
    materials.push(wallMat);

    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-roomWidth / 2, ceilingY / 2, roomDepth / 2 - 3);
    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(roomWidth / 2, ceilingY / 2, roomDepth / 2 - 3);
    scene.add(leftWall, rightWall);

    // Acoustic vertical wall slats between screen wall & signage panels
    const slatGeo = new THREE.BoxGeometry(0.08, ceilingY - 0.6, 0.14);
    const slatMat = new THREE.MeshStandardMaterial({
      color: 0x0e121c,
      roughness: 0.82,
    });
    geometries.push(slatGeo);
    materials.push(slatMat);
    const slatOffsets = [-1.5, -1.1, -0.7, -0.3, 0.1];
    for (const zPos of slatOffsets) {
      const slatL = new THREE.Mesh(slatGeo, slatMat);
      slatL.position.set(-roomWidth / 2 + 0.2, ceilingY / 2, zPos);
      const slatR = new THREE.Mesh(slatGeo, slatMat);
      slatR.position.set(roomWidth / 2 - 0.2, ceilingY / 2, zPos);
      scene.add(slatL, slatR);
    }

    // Back wall
    const backWallGeo = new THREE.BoxGeometry(roomWidth, ceilingY, 0.3);
    const darkWallMat = new THREE.MeshStandardMaterial({
      color: 0x06080e,
      roughness: 0.92,
    });
    geometries.push(backWallGeo);
    materials.push(darkWallMat);
    const backWall = new THREE.Mesh(backWallGeo, darkWallMat);
    backWall.position.set(0, ceilingY / 2, roomDepth - 3);
    scene.add(backWall);

    // Fix C: Proscenium front wall surrounding screen opening (so screen sits IN the wall)
    const screenHalfW = screenDims.width / 2;
    const screenTop = screenDims.centerY + screenDims.height / 2;
    const screenBottom = screenDims.centerY - screenDims.height / 2;
    const sideWingW = Math.max(0.4, roomWidth / 2 - screenHalfW);
    const topApronH = Math.max(0.3, ceilingY - screenTop);
    const bottomApronH = Math.max(0.3, screenBottom);
    const prosceniumZ = screenDims.z - 0.12;

    const wingGeo = new THREE.BoxGeometry(sideWingW, ceilingY, 0.28);
    const topApronGeo = new THREE.BoxGeometry(screenDims.width, topApronH, 0.28);
    const bottomApronGeo = new THREE.BoxGeometry(
      screenDims.width,
      bottomApronH,
      0.28
    );
    geometries.push(wingGeo, topApronGeo, bottomApronGeo);

    const leftWing = new THREE.Mesh(wingGeo, darkWallMat);
    leftWing.position.set(-screenHalfW - sideWingW / 2, ceilingY / 2, prosceniumZ);
    const rightWing = new THREE.Mesh(wingGeo, darkWallMat);
    rightWing.position.set(screenHalfW + sideWingW / 2, ceilingY / 2, prosceniumZ);
    const topApron = new THREE.Mesh(topApronGeo, darkWallMat);
    topApron.position.set(0, screenTop + topApronH / 2, prosceniumZ);
    const bottomApron = new THREE.Mesh(bottomApronGeo, darkWallMat);
    bottomApron.position.set(0, bottomApronH / 2, prosceniumZ);
    scene.add(leftWing, rightWing, topApron, bottomApron);

    // Fix C: 0.15m black masking frame around the screen perimeter (open center)
    const frameThick = 0.15;
    const frameDepth = 0.14;
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0x030407,
      roughness: 0.85,
    });
    const hFrameGeo = new THREE.BoxGeometry(
      screenDims.width + frameThick * 2,
      frameThick,
      frameDepth
    );
    const vFrameGeo = new THREE.BoxGeometry(
      frameThick,
      screenDims.height,
      frameDepth
    );
    geometries.push(hFrameGeo, vFrameGeo);
    materials.push(maskMat);

    const topMask = new THREE.Mesh(hFrameGeo, maskMat);
    topMask.position.set(0, screenTop + frameThick / 2, screenDims.z + 0.02);
    const bottomMask = new THREE.Mesh(hFrameGeo, maskMat);
    bottomMask.position.set(0, screenBottom - frameThick / 2, screenDims.z + 0.02);
    const leftMask = new THREE.Mesh(vFrameGeo, maskMat);
    leftMask.position.set(-screenHalfW - frameThick / 2, screenDims.centerY, screenDims.z + 0.02);
    const rightMask = new THREE.Mesh(vFrameGeo, maskMat);
    rightMask.position.set(screenHalfW + frameThick / 2, screenDims.centerY, screenDims.z + 0.02);
    scene.add(topMask, bottomMask, leftMask, rightMask);

    // Thin lit line along bottom edge of the screen
    const screenEdgeGeo = new THREE.BoxGeometry(
      screenDims.width + frameThick * 2,
      0.04,
      0.06
    );
    const screenEdgeMat = new THREE.MeshBasicMaterial({
      color: theme.accentLight,
      transparent: true,
      opacity: 0.65,
    });
    geometries.push(screenEdgeGeo);
    materials.push(screenEdgeMat);
    const screenBottomEdge = new THREE.Mesh(screenEdgeGeo, screenEdgeMat);
    screenBottomEdge.position.set(
      0,
      screenBottom - frameThick - 0.02,
      screenDims.z + 0.06
    );
    scene.add(screenBottomEdge);

    // Ceiling
    const ceilingGeo = new THREE.PlaneGeometry(roomWidth, roomDepth);
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x04060b,
      roughness: 0.96,
    });
    geometries.push(ceilingGeo);
    materials.push(ceilingMat);
    const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, ceilingY, roomDepth / 2 - 3);
    scene.add(ceiling);

    // Ceiling starfield + twinkling glints
    const starGeo = new THREE.BufferGeometry();
    const starPos: number[] = [];
    for (let i = 0; i < 140; i++) {
      starPos.push(
        (Math.random() - 0.5) * (roomWidth - 1.6),
        ceilingY - 0.08,
        Math.random() * (roomDepth - 2.4) - 1.4
      );
    }
    starGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(starPos, 3)
    );
    const starMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.045,
      transparent: true,
      opacity: 0.48,
      sizeAttenuation: true,
    });
    geometries.push(starGeo);
    materials.push(starMat);
    scene.add(new THREE.Points(starGeo, starMat));

    const glintGeo = new THREE.BufferGeometry();
    const glintPos: number[] = [];
    for (let i = 0; i < 18; i++) {
      glintPos.push(
        (Math.random() - 0.5) * (roomWidth - 2.2),
        ceilingY - 0.07,
        Math.random() * (roomDepth - 3.0) - 1.0
      );
    }
    glintGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(glintPos, 3)
    );
    const glintMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.055,
      transparent: true,
      opacity: 0.72,
      sizeAttenuation: true,
    });
    geometries.push(glintGeo);
    materials.push(glintMat);
    scene.add(new THREE.Points(glintGeo, glintMat));

    // Faint ceiling-edge trim lines attached flush to walls
    const trimGeo = new THREE.BoxGeometry(0.04, 0.04, roomDepth - 2.2);
    const trimMat = new THREE.MeshBasicMaterial({
      color: theme.accentLight,
      transparent: true,
      opacity: theme.isLounge ? 0.42 : 0.22,
    });
    geometries.push(trimGeo);
    materials.push(trimMat);
    const ceilTrimL = new THREE.Mesh(trimGeo, trimMat);
    ceilTrimL.position.set(-roomWidth / 2 + 0.18, ceilingY - 0.06, roomDepth / 2 - 3);
    const ceilTrimR = new THREE.Mesh(trimGeo, trimMat);
    ceilTrimR.position.set(roomWidth / 2 - 0.18, ceilingY - 0.06, roomDepth / 2 - 3);
    scene.add(ceilTrimL, ceilTrimR);

    // Solid angled wall signage panels (3.2m x 2.0m, yawed 20 deg toward audience)
    const signTex = createSignagePanelTexture(screenType, theme.accentHex);
    const glowTex = createSoftGlowTexture(theme.accentHex);
    textures.push(signTex, glowTex);

    const panelBodyGeo = new THREE.BoxGeometry(3.2, 2.0, 0.14);
    const panelEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f18,
      roughness: 0.7,
    });
    const panelFaceMat = new THREE.MeshBasicMaterial({ map: signTex });
    const panelMats: THREE.Material[] = [
      panelEdgeMat,
      panelEdgeMat,
      panelEdgeMat,
      panelEdgeMat,
      panelFaceMat,
      panelEdgeMat,
    ];
    geometries.push(panelBodyGeo);
    materials.push(panelEdgeMat, panelFaceMat);

    const glowPlaneGeo = new THREE.PlaneGeometry(3.8, 2.5);
    const glowPlaneMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    geometries.push(glowPlaneGeo);
    materials.push(glowPlaneMat);

    const panelYaw = (20 * Math.PI) / 180;
    const panelZ = 2.1;

    const leftPanelGroup = new THREE.Group();
    leftPanelGroup.position.set(-roomWidth / 2 + 0.74, screenDims.centerY, panelZ);
    leftPanelGroup.rotation.set(0, Math.PI / 2 - panelYaw, 0);
    const leftPanelMesh = new THREE.Mesh(panelBodyGeo, panelMats);
    const leftGlowMesh = new THREE.Mesh(glowPlaneGeo, glowPlaneMat);
    leftGlowMesh.position.z = -0.09;
    leftPanelGroup.add(leftPanelMesh, leftGlowMesh);
    scene.add(leftPanelGroup);

    const rightPanelGroup = new THREE.Group();
    rightPanelGroup.position.set(roomWidth / 2 - 0.74, screenDims.centerY, panelZ);
    rightPanelGroup.rotation.set(0, -Math.PI / 2 + panelYaw, 0);
    const rightPanelMesh = new THREE.Mesh(panelBodyGeo, panelMats);
    const rightGlowMesh = new THREE.Mesh(glowPlaneGeo, glowPlaneMat);
    rightGlowMesh.position.z = -0.09;
    rightPanelGroup.add(rightPanelMesh, rightGlowMesh);
    scene.add(rightPanelGroup);

    // Fix E: Hall props (instanced sconces, speakers, green EXIT signs, aisle step lights)
    const dummy = new THREE.Object3D();

    // 1. Wall sconces along both side walls every ~4m
    const sconceZList: number[] = [];
    for (let z = 4.5; z < roomDepth - 4.0; z += 4.0) {
      sconceZList.push(z);
    }
    if (sconceZList.length > 0) {
      const sconceGeo = new THREE.BoxGeometry(0.12, 0.42, 0.16);
      const sconceMat = new THREE.MeshStandardMaterial({
        color: 0x3b2c1a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.6,
      });
      geometries.push(sconceGeo);
      materials.push(sconceMat);
      const sconceInst = new THREE.InstancedMesh(
        sconceGeo,
        sconceMat,
        sconceZList.length * 2
      );
      let sIdx = 0;
      for (const z of sconceZList) {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(-roomWidth / 2 + 0.22, 3.6, z);
        dummy.updateMatrix();
        sconceInst.setMatrixAt(sIdx++, dummy.matrix);

        dummy.position.set(roomWidth / 2 - 0.22, 3.6, z);
        dummy.updateMatrix();
        sconceInst.setMatrixAt(sIdx++, dummy.matrix);
      }
      sconceInst.instanceMatrix.needsUpdate = true;
      scene.add(sconceInst);
    }

    // 2. Speaker boxes on both side walls near screen & mid-hall
    const speakerZList = [0.6, 5.2, 9.8];
    const speakerGeo = new THREE.BoxGeometry(0.28, 0.56, 0.36);
    const speakerMat = new THREE.MeshStandardMaterial({
      color: 0x10141d,
      roughness: 0.85,
      metalness: 0.12,
    });
    geometries.push(speakerGeo);
    materials.push(speakerMat);
    const speakerInst = new THREE.InstancedMesh(
      speakerGeo,
      speakerMat,
      speakerZList.length * 2
    );
    let spIdx = 0;
    for (const z of speakerZList) {
      dummy.position.set(-roomWidth / 2 + 0.32, 5.7, z);
      dummy.rotation.set(0.15, 0, -0.18);
      dummy.updateMatrix();
      speakerInst.setMatrixAt(spIdx++, dummy.matrix);

      dummy.position.set(roomWidth / 2 - 0.32, 5.7, z);
      dummy.rotation.set(0.15, 0, 0.18);
      dummy.updateMatrix();
      speakerInst.setMatrixAt(spIdx++, dummy.matrix);
    }
    speakerInst.instanceMatrix.needsUpdate = true;
    scene.add(speakerInst);

    // 3. Green "EXIT" signs on both back corners
    const exitTex = createExitSignTexture();
    textures.push(exitTex);
    const exitGeo = new THREE.BoxGeometry(0.72, 0.3, 0.06);
    const exitBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0b1210,
      roughness: 0.7,
    });
    const exitFaceMat = new THREE.MeshBasicMaterial({ map: exitTex });
    const exitMats: THREE.Material[] = [
      exitBodyMat,
      exitBodyMat,
      exitBodyMat,
      exitBodyMat,
      exitFaceMat,
      exitFaceMat,
    ];
    geometries.push(exitGeo);
    materials.push(exitBodyMat, exitFaceMat);

    const exitL = new THREE.Mesh(exitGeo, exitMats);
    exitL.position.set(-roomWidth / 2 + 1.4, 6.2, roomDepth - 3.22);
    const exitR = new THREE.Mesh(exitGeo, exitMats);
    exitR.position.set(roomWidth / 2 - 1.4, 6.2, roomDepth - 3.22);
    scene.add(exitL, exitR);

    // Flat cinema screen mesh (1:1 alignment with CSS3DObject) + clean backdrop
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 1024;
    screenCanvas.height = 512;
    const ctx = screenCanvas.getContext("2d");
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    textures.push(screenTex);

    if (ctx) {
      drawCleanBackdropFallback(ctx);
      screenTex.needsUpdate = true;

      if (backdropUrl) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        const proxiedUrl = backdropUrl.startsWith("http")
          ? `/_next/image?url=${encodeURIComponent(backdropUrl)}&w=1200&q=85`
          : backdropUrl;
        img.onload = () => {
          if (disposed) return;
          const imgRatio = img.width / Math.max(1, img.height);
          const canvasRatio = 1024 / 512;
          let drawW = 1024;
          let drawH = 512;
          let offsetX = 0;
          let offsetY = 0;
          if (imgRatio > canvasRatio) {
            drawW = 512 * imgRatio;
            offsetX = (1024 - drawW) / 2;
          } else {
            drawH = 1024 / imgRatio;
            offsetY = (512 - drawH) / 2;
          }
          ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
          screenTex.needsUpdate = true;
        };
        img.onerror = () => {
          if (disposed) return;
          drawCleanBackdropFallback(ctx);
          screenTex.needsUpdate = true;
        };
        img.src = proxiedUrl;
      }
    }

    const screenGeo = new THREE.PlaneGeometry(screenDims.width, screenDims.height);
    const screenPosterMat = new THREE.MeshBasicMaterial({ map: screenTex });
    const screenHoleMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      opacity: 0,
      blending: THREE.NoBlending,
      transparent: false,
    });
    geometries.push(screenGeo);
    materials.push(screenPosterMat, screenHoleMat);

    const screenMesh = new THREE.Mesh(
      screenGeo,
      hasActiveTrailer ? screenHoleMat : screenPosterMat
    );
    screenMesh.position.set(0, screenDims.centerY, screenDims.z);
    scene.add(screenMesh);
    screenMeshRef.current = screenMesh;
    screenPosterMatRef.current = screenPosterMat;
    screenHoleMatRef.current = screenHoleMat;

    // Fix A & E: Stepped risers, thin emissive riser strips, and aisle step light dots
    const rowLetters = getRowLetters(rowsCount);
    const riserGeo = new THREE.BoxGeometry(roomWidth - 0.7, 0.42, rowSpacing);
    const riserMat = new THREE.MeshStandardMaterial({
      color: 0x090c14,
      roughness: 0.94,
    });
    const riserStripGeo = new THREE.BoxGeometry(roomWidth - 1.2, 0.022, 0.025);
    const riserStripMat = new THREE.MeshBasicMaterial({
      color: theme.riserStripColor,
      transparent: true,
      opacity: 0.42,
    });
    const stepDotGeo = new THREE.BoxGeometry(0.06, 0.03, 0.04);
    const stepDotMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.75,
    });
    geometries.push(riserGeo, riserStripGeo, stepDotGeo);
    materials.push(riserMat, riserStripMat, stepDotMat);

    const riserInst = new THREE.InstancedMesh(riserGeo, riserMat, rowLetters.length);
    const stripInst = new THREE.InstancedMesh(
      riserStripGeo,
      riserStripMat,
      rowLetters.length
    );
    const dotInst = new THREE.InstancedMesh(
      stepDotGeo,
      stepDotMat,
      rowLetters.length * 2
    );

    const aisleCenterX = computeCenterAisleX(colsCount, screenType);
    dummy.rotation.set(0, 0, 0);
    rowLetters.forEach((_, rIdx) => {
      const riserY = rIdx * 0.42;
      const rowZ = 4.2 + rIdx * rowSpacing;
      dummy.position.set(0, riserY - 0.21, rowZ);
      dummy.updateMatrix();
      riserInst.setMatrixAt(rIdx, dummy.matrix);

      dummy.position.set(0, riserY - 0.015, rowZ - rowSpacing / 2 + 0.02);
      dummy.updateMatrix();
      stripInst.setMatrixAt(rIdx, dummy.matrix);

      dummy.position.set(aisleCenterX - 0.46, riserY + 0.015, rowZ - rowSpacing / 2 + 0.03);
      dummy.updateMatrix();
      dotInst.setMatrixAt(rIdx * 2, dummy.matrix);

      dummy.position.set(aisleCenterX + 0.46, riserY + 0.015, rowZ - rowSpacing / 2 + 0.03);
      dummy.updateMatrix();
      dotInst.setMatrixAt(rIdx * 2 + 1, dummy.matrix);
    });
    riserInst.instanceMatrix.needsUpdate = true;
    stripInst.instanceMatrix.needsUpdate = true;
    dotInst.instanceMatrix.needsUpdate = true;
    scene.add(riserInst, stripInst, dotInst);

    // Fix A: Individual RoundedBox chairs with fabric noise & center aisle gap
    const fabricTex = createFabricNoiseTexture();
    textures.push(fabricTex);
    const chairGeo = createRoundedChairGeometry(theme.isLounge);
    const chairMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: fabricTex,
      roughness: 0.85,
      metalness: 0.04,
    });
    geometries.push(chairGeo);
    materials.push(chairMat);

    const totalSeats = rowLetters.length * colsCount;
    const seatInstanced = new THREE.InstancedMesh(
      chairGeo,
      chairMat,
      totalSeats
    );
    const seatCodes: string[] = [];

    let instanceIdx = 0;
    dummy.rotation.set(0, 0, 0);
    rowLetters.forEach((letter, rIdx) => {
      for (let c = 1; c <= colsCount; c++) {
        const code = formatSeatCode(letter, c);
        const gridPos = computeSeatGridPosition(rIdx, c, colsCount, screenType);
        dummy.position.set(gridPos.x, gridPos.riserY, gridPos.z);
        dummy.updateMatrix();
        seatInstanced.setMatrixAt(instanceIdx, dummy.matrix);
        seatCodes.push(code);
        instanceIdx++;
      }
    });
    seatInstanced.instanceMatrix.needsUpdate = true;
    scene.add(seatInstanced);
    seatInstancedRef.current = seatInstanced;
    seatCodesRef.current = seatCodes;

    // Pointer drag-to-look + click-to-toggle-play + wheel zoom + touch pinch zoom
    let dragging = false;
    let movedPixels = 0;
    let lastX = 0;
    let lastY = 0;
    let pinchStartDist = 0;
    let pinchStartFov = defaultFov;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      movedPixels = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      movedPixels += Math.hypot(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;
      lookAnglesRef.current = clampLookAngles(
        lookAnglesRef.current.yawRad - dx * 0.0042,
        lookAnglesRef.current.pitchRad - dy * 0.0042
      );
    };
    const onPointerUp = (e: PointerEvent) => {
      if (dragging && movedPixels < 6 && e.target === renderer.domElement) {
        handleTogglePlayPause();
      }
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetFovRef.current = clampZoomFov(
        targetFovRef.current + e.deltaY * 0.035
      );
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        dragging = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartFov = targetFovRef.current;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const scale = pinchStartDist / Math.max(10, dist);
        targetFovRef.current = clampZoomFov(pinchStartFov * scale);
      }
    };
    const onTouchEnd = () => {
      pinchStartDist = 0;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    domEl.addEventListener("wheel", onWheel, { passive: false });
    domEl.addEventListener("touchstart", onTouchStart, { passive: true });
    domEl.addEventListener("touchmove", onTouchMove, { passive: false });
    domEl.addEventListener("touchend", onTouchEnd);

    const onResize = () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      cssCamera.aspect = w / h;
      cssCamera.updateProjectionMatrix();
      renderer.setSize(w, h);
      cssRenderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    let rafId = 0;

    function animate(now: number) {
      rafId = requestAnimationFrame(animate);

      const target = targetCameraRef.current;
      if (reducedMotion) {
        camera.position.set(target.x, target.y, target.z);
        if (Math.abs(camera.fov - targetFovRef.current) > 0.05) {
          camera.fov = targetFovRef.current;
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.x += (target.x - camera.position.x) * 0.1;
        camera.position.y += (target.y - camera.position.y) * 0.1;
        camera.position.z += (target.z - camera.position.z) * 0.1;
        if (Math.abs(camera.fov - targetFovRef.current) > 0.05) {
          camera.fov += (targetFovRef.current - camera.fov) * 0.14;
          camera.updateProjectionMatrix();
        }
      }

      const sec = now * 0.001;
      // Subtle twinkle on brighter star glints (zero allocations)
      glintMat.opacity = 0.52 + 0.28 * Math.sin(sec * 2.2);

      // Fix D: Smooth +/-8% screen light spill flicker while playing, static when paused
      if (hasActiveTrailer && !isPausedRef.current && !reducedMotion) {
        const flicker =
          1 + 0.05 * Math.sin(sec * 3.1) + 0.03 * Math.sin(sec * 7.3);
        screenSpillLight.intensity = baseSpillIntensity * flicker;
      } else {
        screenSpillLight.intensity = baseSpillIntensity;
      }

      const dir = computeSeatLookDirection(
        lookAnglesRef.current.yawRad,
        lookAnglesRef.current.pitchRad
      );
      camera.up.set(0, 1, 0);
      camera.lookAt(
        camera.position.x + dir.dx,
        camera.position.y + dir.dy,
        camera.position.z + dir.dz
      );

      cssCamera.position.set(
        camera.position.x * CSS_SCALE,
        camera.position.y * CSS_SCALE,
        camera.position.z * CSS_SCALE
      );
      cssCamera.quaternion.copy(camera.quaternion);
      if (Math.abs(cssCamera.fov - camera.fov) > 0.01) {
        cssCamera.fov = camera.fov;
        cssCamera.updateProjectionMatrix();
      }

      cssRenderer.render(cssScene, cssCamera);
      renderer.render(scene, camera);
    }

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cameraRef.current = null;
      screenMeshRef.current = null;
      screenPosterMatRef.current = null;
      screenHoleMatRef.current = null;
      seatInstancedRef.current = null;
      seatCodesRef.current = [];
      cssSceneRef.current = null;
      cssObjRef.current = null;
      iframeRef.current = null;
      videoElRef.current = null;

      cancelAnimationFrame(rafId);
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      domEl.removeEventListener("wheel", onWheel);
      domEl.removeEventListener("touchstart", onTouchStart);
      domEl.removeEventListener("touchmove", onTouchMove);
      domEl.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("resize", onResize);

      for (const l of lights) l.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      renderer.dispose();
      container.innerHTML = "";
      cssContainer.innerHTML = "";
    };
  }, [
    open,
    screenType,
    rowsCount,
    colsCount,
    hallName,
    backdropUrl,
    hasActiveTrailer,
    handleTogglePlayPause,
  ]);

  // Update InstancedMesh seat colors without rebuilding WebGL scene
  useEffect(() => {
    const instanced = seatInstancedRef.current;
    const codes = seatCodesRef.current;
    if (!open || !instanced || codes.length === 0) return;

    const theme = getRoomTheme(screenType, hallName);
    const tmpColor = new THREE.Color();
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i];
      const rowIsVip = vipSet.has(code.charAt(0));
      let hex = rowIsVip ? theme.vipSeatColor : theme.seatColor;
      if (occupiedSeats.has(code)) hex = 0x141822;
      if (selectedSeats.includes(code)) hex = 0x1d6b68;
      if (code === activeSeat) hex = 0x228b78;
      tmpColor.setHex(hex);
      instanced.setColorAt(i, tmpColor);
    }
    if (instanced.instanceColor) {
      instanced.instanceColor.needsUpdate = true;
    }
  }, [open, screenType, hallName, vipSet, occupiedSeats, selectedSeats, activeSeat]);

  // Fix B: Clean chrome-free video / 125% clipped YouTube iframe inside CSS3DObject
  useEffect(() => {
    const screenMesh = screenMeshRef.current;
    const posterMat = screenPosterMatRef.current;
    const holeMat = screenHoleMatRef.current;
    const cssScene = cssSceneRef.current;
    if (!open || !screenMesh || !posterMat || !holeMat || !cssScene) return;

    if (cssObjRef.current) {
      cssScene.remove(cssObjRef.current);
      cssObjRef.current.element.remove();
      cssObjRef.current = null;
      iframeRef.current = null;
      videoElRef.current = null;
    }

    if (hasActiveTrailer) {
      const { roomWidth } = computeRoomDimensions(
        rowsCount,
        colsCount,
        screenType
      );
      const screenDims = computeScreenDimensions(roomWidth, screenType);
      const cssW = 1280;
      const cssH = 720;

      const wrapper = document.createElement("div");
      wrapper.style.position = "relative";
      wrapper.style.width = `${cssW}px`;
      wrapper.style.height = `${cssH}px`;
      wrapper.style.background = "#000000";
      wrapper.style.overflow = "hidden";
      wrapper.style.pointerEvents = "none";

      if (videoUrl) {
        const video = document.createElement("video");
        video.src = videoUrl;
        video.autoplay = true;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.style.width = "100%";
        video.style.height = "100%";
        video.style.objectFit = "cover";
        video.style.display = "block";
        video.style.pointerEvents = "none";
        video.onerror = () => setTrailerFailed(true);
        wrapper.appendChild(video);
        videoElRef.current = video;
      } else if (trailerKey) {
        const iframe = document.createElement("iframe");
        iframe.src = `https://www.youtube-nocookie.com/embed/${trailerKey}?cc_load_policy=0&iv_load_policy=3&disablekb=1&fs=0&controls=0&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&mute=1&autoplay=1`;
        iframe.title = `${movieTitle} trailer`;
        iframe.allow =
          "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        // Overscan 125% centered inside overflow:hidden clip to crop YouTube chrome
        iframe.style.position = "absolute";
        iframe.style.top = "-12.5%";
        iframe.style.left = "-12.5%";
        iframe.style.width = "125%";
        iframe.style.height = "125%";
        iframe.style.border = "0";
        iframe.style.display = "block";
        iframe.style.pointerEvents = "none";
        wrapper.appendChild(iframe);
        iframeRef.current = iframe;
      }

      const CSS_SCALE = 100;
      const cssObj = new CSS3DObject(wrapper);
      cssObj.element.style.pointerEvents = "none";
      cssObj.position.set(
        0,
        screenDims.centerY * CSS_SCALE,
        (screenDims.z + 0.01) * CSS_SCALE
      );
      cssObj.rotation.set(0, 0, 0);
      cssObj.scale.set(
        (screenDims.width * CSS_SCALE) / cssW,
        (screenDims.height * CSS_SCALE) / cssH,
        1
      );
      cssScene.add(cssObj);
      cssObjRef.current = cssObj;
      screenMesh.material = holeMat;
    } else {
      screenMesh.material = posterMat;
    }

    return () => {
      if (cssObjRef.current && cssSceneRef.current) {
        cssSceneRef.current.remove(cssObjRef.current);
        cssObjRef.current.element.remove();
        cssObjRef.current = null;
        iframeRef.current = null;
        videoElRef.current = null;
      }
      if (screenMeshRef.current && screenPosterMatRef.current) {
        screenMeshRef.current.material = screenPosterMatRef.current;
      }
    };
  }, [
    open,
    hasActiveTrailer,
    trailerKey,
    videoUrl,
    movieTitle,
    rowsCount,
    colsCount,
    screenType,
  ]);

  if (!open || typeof document === "undefined") return null;

  const confirmCount = selectedSeats.length;
  const confirmLabel =
    confirmCount > 0
      ? `Confirm ${confirmCount} ${confirmCount === 1 ? "seat" : "seats"} · ${formatCurrency(computedTotalCents)}`
      : `Add ${activeSeat} & Confirm · ${formatCurrency(seatPrice)}`;

  function handleConfirmClick() {
    if (selectedSeats.length === 0 && !isOccupied) {
      onToggleSeat(activeSeat);
    }
    if (onConfirmSeats) {
      onConfirmSeats();
    } else {
      onClose();
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auditorium-3d-title"
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[#05070c] text-[#f4f6fa]"
    >
      {/* Full-viewport 3D stage (CSS3D behind WebGL cutout) */}
      <div className="relative isolate h-full w-full overflow-hidden bg-[#05070c]">
        <div
          ref={cssMountRef}
          className="pointer-events-none absolute inset-0 z-0 isolate overflow-hidden"
        />
        <div
          ref={mountRef}
          className="relative z-10 isolate h-full w-full touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Centered Screen Play/Pause Indicator */}
        {hasActiveTrailer && (
          <button
            type="button"
            onClick={handleTogglePlayPause}
            aria-label={isPaused ? "Play trailer" : "Pause trailer"}
            className={`absolute top-[42%] left-1/2 z-20 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 transform-gpu items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-md transition-opacity ${
              isPaused ? "opacity-95" : "opacity-0 hover:opacity-85"
            }`}
          >
            {isPaused ? (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="ml-0.5 h-6 w-6"
                aria-hidden="true"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-6 w-6"
                aria-hidden="true"
              >
                <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
              </svg>
            )}
          </button>
        )}

        {/* Top-left Back Arrow */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to seat map"
          className="absolute top-4 left-4 z-30 inline-flex h-11 w-11 transform-gpu items-center justify-center rounded-full border border-[#2c3548] bg-[#0b0f18]/85 text-[#f4f6fa] backdrop-blur-md transition-colors hover:border-[#3b82f6] hover:bg-[#131927]"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
        </button>

        {/* Top-center Screen Pill with Green Dot */}
        <div className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 transform-gpu">
          <div
            id="auditorium-3d-title"
            className="inline-flex items-center gap-2 rounded-full border border-[#2c3548] bg-[#0b0f18]/85 px-4 py-2 text-xs font-semibold tracking-wide text-[#f4f6fa] shadow-lg backdrop-blur-md sm:text-sm"
          >
            <span
              className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"
              aria-hidden="true"
            />
            <span>
              {screenType} &middot; View from {activeSeat}
            </span>
          </div>
        </div>

        {/* Fix F: Bottom-left Control Bar offset left-14 (56px) clear of dev badge */}
        <div className="absolute bottom-4 left-14 z-30 flex transform-gpu flex-wrap items-center gap-2 rounded-xl border border-[#262d3d] bg-[#0b0f18]/88 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
          <span className="hidden text-[#a6b0c2] sm:inline">
            Drag to look around &middot; scroll to zoom
          </span>
          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex min-h-[36px] items-center rounded-md border border-[#323c52] bg-[#141a26] px-3 font-semibold text-[#f4f6fa] transition-colors hover:border-[#3b82f6]"
          >
            Reset view
          </button>
          <button
            type="button"
            onClick={handleToggleSound}
            disabled={!hasActiveTrailer}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#323c52] bg-[#141a26] px-3 font-semibold text-[#f4f6fa] transition-colors hover:border-[#2dd4bf] disabled:opacity-45"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                !isMuted && hasActiveTrailer ? "bg-emerald-400" : "bg-[#64748b]"
              }`}
              aria-hidden="true"
            />
            {isMuted || !hasActiveTrailer ? "Sound off" : "Sound on"}
          </button>
        </div>

        {/* Right-Docked Collapsible Info Panel (Bottom Sheet on Mobile) */}
        <aside
          aria-label="Seat details and booking actions"
          className={`fixed right-3 bottom-3 left-3 z-30 flex transform-gpu flex-col transition-transform duration-200 md:top-16 md:right-4 md:bottom-4 md:left-auto md:w-[320px] ${
            panelOpen
              ? "translate-y-0 md:translate-x-0"
              : "translate-y-[calc(100%-44px)] md:translate-y-0 md:translate-x-[calc(100%+16px)]"
          }`}
        >
          {/* Collapse / Expand Tab */}
          <button
            type="button"
            onClick={() => setPanelOpen((prev) => !prev)}
            className="mx-auto mb-1 inline-flex h-8 items-center justify-center rounded-full border border-[#2c3548] bg-[#0d111a]/92 px-3 text-[11px] font-semibold tracking-wider text-[#cbd5e1] uppercase shadow-lg backdrop-blur-md hover:border-[#3b82f6] md:absolute md:top-1/2 md:-left-8 md:mx-0 md:mb-0 md:h-20 md:w-8 md:-translate-y-1/2 md:rounded-l-lg md:rounded-r-none md:border-r-0 md:px-0"
          >
            <span className="md:[writing-mode:vertical-rl] md:rotate-180">
              {panelOpen ? "Close" : "Open"}
            </span>
          </button>

          <div className="flex max-h-[60dvh] flex-col overflow-y-auto rounded-2xl border border-[#262d3d] bg-[#0d111a]/92 p-5 shadow-2xl backdrop-blur-xl md:h-full md:max-h-none">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-code rounded bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold tracking-widest text-emerald-400 uppercase">
                {stats.tag}
              </span>
              <span className="text-[11px] font-medium text-[#94a3b8]">
                {hallName}
              </span>
            </div>

            <div className="mt-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-[#f4f6fa]">
                  Row {stats.rowLetter}, Seat {stats.col}
                </h2>
                <p className="mt-0.5 text-xs font-medium text-[#a6b0c2]">
                  {stats.seatTypeLabel} &middot; {formatCurrency(seatPrice)}
                </p>
              </div>
              <button
                type="button"
                disabled={isOccupied}
                onClick={() => onToggleSeat(activeSeat)}
                className={`mt-0.5 inline-flex min-h-[34px] items-center rounded-md px-2.5 text-xs font-semibold transition-colors disabled:opacity-45 ${
                  isOccupied
                    ? "bg-[#1f2636] text-[#94a3b8]"
                    : isSelected
                    ? "border border-[#f87171]/60 bg-[#f87171]/15 text-[#fca5a5] hover:bg-[#f87171]/25"
                    : "border border-[#3b82f6]/60 bg-[#2563eb]/20 text-[#93c5fd] hover:bg-[#2563eb]/35"
                }`}
              >
                {isOccupied ? "Taken" : isSelected ? "Remove" : "Add"}
              </button>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold tracking-wider text-[#94a3b8] uppercase">
                <span>
                  {selectedSeats.length > 0 ? "Selected seats" : "Previewing seat"}
                </span>
                <span>{sortedChips.length}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sortedChips.map((code) => {
                  const isCurrent = code === activeSeat;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setActiveSeat(code)}
                      className={`font-mono-code inline-flex min-h-[32px] items-center rounded-md border px-2.5 text-xs font-bold transition-colors ${
                        isCurrent
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                          : "border-[#2c3548] bg-[#141a26] text-[#cbd5e1] hover:border-[#3b82f6]"
                      }`}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[#222938] bg-[#121723]/90 p-2.5 text-center">
                <dt className="text-[10px] font-medium tracking-wide text-[#94a3b8] uppercase">
                  To screen
                </dt>
                <dd className="font-mono-code mt-1 text-sm font-bold text-[#f4f6fa]">
                  {stats.distanceMeters} m
                </dd>
              </div>
              <div className="rounded-lg border border-[#222938] bg-[#121723]/90 p-2.5 text-center">
                <dt className="text-[10px] font-medium tracking-wide text-[#94a3b8] uppercase">
                  Field of view
                </dt>
                <dd className="font-mono-code mt-1 text-sm font-bold text-[#f4f6fa]">
                  {stats.fovDegrees}&deg;
                </dd>
              </div>
              <div className="rounded-lg border border-[#222938] bg-[#121723]/90 p-2.5 text-center">
                <dt className="text-[10px] font-medium tracking-wide text-[#94a3b8] uppercase">
                  Offset
                </dt>
                <dd className="font-mono-code mt-1 text-xs font-bold text-[#f4f6fa]">
                  {stats.offsetLabel}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-lg border border-[#222938] bg-[#121723]/90 p-3">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="seat-sound-slider"
                  className="font-semibold text-[#cbd5e1]"
                >
                  Seat sound
                </label>
                <span className="font-mono-code font-bold text-emerald-400">
                  {soundVolume}%
                </span>
              </div>
              <input
                id="seat-sound-slider"
                type="range"
                min={0}
                max={100}
                value={soundVolume}
                onChange={(e) => setSoundVolume(Number(e.target.value))}
                className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#262f42] accent-emerald-400"
              />
              <p className="mt-1.5 text-[11px] text-[#94a3b8]">
                {isMuted
                  ? "Unmute trailer in bottom bar to hear seat acoustics."
                  : `Acoustic output calibrated for ${stats.distanceMeters} m.`}
              </p>
            </div>

            <div className="mt-auto flex flex-col gap-2 pt-5">
              <button
                type="button"
                disabled={selectedSeats.length === 0 && isOccupied}
                onClick={handleConfirmClick}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-45"
              >
                {confirmLabel}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-[#2c3548] bg-[#141a26] px-4 text-xs font-semibold text-[#cbd5e1] transition-colors hover:border-[#3b82f6] hover:text-white"
              >
                Change seats
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>,
    document.body
  );
}
