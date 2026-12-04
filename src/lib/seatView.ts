export const SCREEN_Z = -2.2;
export const EYE_BASE_Y = 1.15;
export const ROW_RISE_Y = 0.42;
export const FRONT_ROW_Z = 4.2;

export const MAX_YAW_RAD = (60 * Math.PI) / 180;
export const MIN_PITCH_RAD = (-15 * Math.PI) / 180;
export const MAX_PITCH_RAD = (20 * Math.PI) / 180;

export const MIN_FOV_DEG = 50;
export const MAX_FOV_DEG = 85;
export const MIN_ZOOM_FOV_DEG = 40;
export const MAX_ZOOM_FOV_DEG = 85;

export type SeatCameraPosition = {
  x: number;
  y: number;
  z: number;
};

export type SeatGridPosition = {
  x: number;
  riserY: number;
  z: number;
};

export type LookDirection = {
  dx: number;
  dy: number;
  dz: number;
};

export type SeatViewTag = "SWEET SPOT" | "UP CLOSE" | "FULL PICTURE";

export type SeatViewStats = {
  rowLetter: string;
  col: number;
  seatTypeLabel: "VIP" | "Standard";
  distanceMeters: number;
  fovDegrees: number;
  offsetMeters: number;
  offsetDirection: "center" | "left" | "right";
  offsetLabel: string;
  tag: SeatViewTag;
  defaultVolume: number;
};

export function parseSeatCodeSafe(
  seatCode: string,
  colsCount: number
): { rowLetter: string; rowIndex: number; col: number } {
  const match = /^([A-Za-z])(\d{1,2})$/.exec(seatCode.trim());
  if (!match) {
    return {
      rowLetter: "D",
      rowIndex: 3,
      col: Math.max(1, Math.ceil(colsCount / 2)),
    };
  }
  const rowLetter = match[1].toUpperCase();
  const rowIndex = Math.max(0, rowLetter.charCodeAt(0) - 65);
  const col = Math.max(1, Math.min(colsCount, Number(match[2])));
  return { rowLetter, rowIndex, col };
}

export function getSeatSpacing(screenType: string): {
  seatSpacing: number;
  rowSpacing: number;
  aisleGap: number;
} {
  if (screenType === "Lounge Recliners") {
    return { seatSpacing: 1.15, rowSpacing: 1.85, aisleGap: 1.15 };
  }
  return { seatSpacing: 0.85, rowSpacing: 1.45, aisleGap: 0.95 };
}

export function getCenterAisleColumn(colsCount: number): number {
  return Math.floor(colsCount / 2);
}

/**
 * Pure seat grid -> 3D world position matching the 2D seat map,
 * including the center aisle gap between column `midCol` and `midCol + 1`.
 */
export function computeSeatGridPosition(
  rowIndex: number,
  col: number,
  colsCount: number,
  screenType: string
): SeatGridPosition {
  const { seatSpacing, rowSpacing, aisleGap } = getSeatSpacing(screenType);
  const midCol = getCenterAisleColumn(colsCount);
  const hasAisle = colsCount >= 2 && midCol > 0 && midCol < colsCount;
  const clampedCol = Math.max(1, Math.min(colsCount, col));

  const rawX =
    (clampedCol - 1) * seatSpacing +
    (hasAisle && clampedCol > midCol ? aisleGap : 0);
  const totalSpan =
    (colsCount - 1) * seatSpacing + (hasAisle ? aisleGap : 0);

  return {
    x: rawX - totalSpan / 2,
    riserY: Math.max(0, rowIndex) * ROW_RISE_Y,
    z: FRONT_ROW_Z + Math.max(0, rowIndex) * rowSpacing,
  };
}

export function computeCenterAisleX(
  colsCount: number,
  screenType: string
): number {
  const midCol = getCenterAisleColumn(colsCount);
  if (colsCount < 2 || midCol <= 0 || midCol >= colsCount) return 0;
  const left = computeSeatGridPosition(0, midCol, colsCount, screenType).x;
  const right = computeSeatGridPosition(0, midCol + 1, colsCount, screenType).x;
  return (left + right) / 2;
}

export function computeRoomDimensions(
  rowsCount: number,
  colsCount: number,
  screenType: string
): { roomWidth: number; roomDepth: number } {
  const { seatSpacing, rowSpacing, aisleGap } = getSeatSpacing(screenType);
  const seatBlockWidth = (colsCount - 1) * seatSpacing + aisleGap + 1.2;
  const roomWidth = Math.max(17.6, seatBlockWidth + 5.8);
  const roomDepth = Math.max(17.0, rowsCount * rowSpacing + 8.5);
  return { roomWidth, roomDepth };
}

export function computeScreenDimensions(
  roomWidth: number,
  screenType: string
): { width: number; height: number; centerY: number; z: number } {
  const isImax = screenType === "IMAX" || screenType === "Infinity Vision";
  // ~25% wider screen so it fills ~45-55% of viewport width at sweet-spot rows
  const width = isImax
    ? Math.max(15.6, Math.min(roomWidth - 1.6, 18.4))
    : Math.max(14.8, Math.min(roomWidth - 2.0, 17.2));
  const height = Math.min(6.8, Number((width * 0.43).toFixed(2)));
  const centerY = height / 2 + 1.1;
  return { width, height, centerY, z: SCREEN_Z };
}

export function computeSeatCameraPosition(
  seatCode: string,
  colsCount: number,
  screenType: string
): SeatCameraPosition {
  const { rowIndex, col } = parseSeatCodeSafe(seatCode, colsCount);
  const pos = computeSeatGridPosition(rowIndex, col, colsCount, screenType);
  return {
    x: pos.x,
    y: EYE_BASE_Y + pos.riserY,
    z: pos.z,
  };
}

export function clampLookAngles(
  yawRad: number,
  pitchRad: number
): { yawRad: number; pitchRad: number } {
  return {
    yawRad: Math.max(-MAX_YAW_RAD, Math.min(MAX_YAW_RAD, yawRad)),
    pitchRad: Math.max(MIN_PITCH_RAD, Math.min(MAX_PITCH_RAD, pitchRad)),
  };
}

export function computeSeatLookDirection(
  yawRad: number,
  pitchRad: number
): LookDirection {
  const clamped = clampLookAngles(yawRad, pitchRad);
  const cosPitch = Math.cos(clamped.pitchRad);
  return {
    dx: Math.sin(clamped.yawRad) * cosPitch,
    dy: Math.sin(clamped.pitchRad),
    dz: -Math.cos(clamped.yawRad) * cosPitch,
  };
}

export function clampZoomFov(fovDeg: number): number {
  return Math.max(MIN_ZOOM_FOV_DEG, Math.min(MAX_ZOOM_FOV_DEG, fovDeg));
}

export function computeDefaultCameraFov(
  distanceToScreenZ: number,
  screenWidth: number,
  aspect: number
): number {
  const safeDist = Math.max(2, distanceToScreenZ);
  const safeAspect = Math.max(0.6, aspect);
  // Target screen occupying ~52% of viewport width at sweet-spot rows
  const targetHalfTanX = screenWidth / (2 * safeDist * 0.52);
  const vFovRad = 2 * Math.atan(targetHalfTanX / safeAspect);
  const vFovDeg = (vFovRad * 180) / Math.PI;
  return Math.round(clampZoomFov(vFovDeg));
}

export function computeSeatFovDegrees(
  distanceToScreenZ: number,
  screenWidth: number
): number {
  const safeDist = Math.max(1.5, distanceToScreenZ);
  const rawDeg = ((2 * Math.atan(screenWidth / (2 * safeDist))) * 180) / Math.PI;
  return Math.max(MIN_FOV_DEG, Math.min(MAX_FOV_DEG, Math.round(rawDeg)));
}

export function computeSeatTag(
  rowIndex: number,
  rowsCount: number,
  absOffsetMeters: number
): SeatViewTag {
  if (rowIndex <= 1) return "UP CLOSE";
  const sweetStart = Math.max(2, Math.floor(rowsCount * 0.35));
  const sweetEnd = Math.min(rowsCount - 1, Math.ceil(rowsCount * 0.8));
  if (rowIndex >= sweetStart && rowIndex <= sweetEnd && absOffsetMeters <= 3.1) {
    return "SWEET SPOT";
  }
  return "FULL PICTURE";
}

export function computeSeatSoundVolume(distanceMeters: number): number {
  const safeDist = Math.max(0, distanceMeters);
  return Math.round(Math.max(35, Math.min(100, 114 - safeDist * 3.2)));
}

export function sortSeatCodes(seatCodes: readonly string[]): string[] {
  const unique = Array.from(
    new Set(seatCodes.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  return unique.sort((a, b) => {
    const matchA = /^([A-Z])(\d+)$/.exec(a);
    const matchB = /^([A-Z])(\d+)$/.exec(b);
    if (!matchA || !matchB) return a.localeCompare(b);
    if (matchA[1] !== matchB[1]) return matchA[1].localeCompare(matchB[1]);
    return Number(matchA[2]) - Number(matchB[2]);
  });
}

export function computeSeatViewStats(
  seatCode: string,
  rowsCount: number,
  colsCount: number,
  screenType: string,
  isVip: boolean
): SeatViewStats {
  const { rowLetter, rowIndex, col } = parseSeatCodeSafe(seatCode, colsCount);
  const cam = computeSeatCameraPosition(seatCode, colsCount, screenType);
  const { roomWidth } = computeRoomDimensions(rowsCount, colsCount, screenType);
  const screen = computeScreenDimensions(roomWidth, screenType);

  const dz = Math.max(1, cam.z - SCREEN_Z);
  const distanceMeters = Number(Math.hypot(dz, cam.x).toFixed(1));
  const fovDegrees = computeSeatFovDegrees(dz, screen.width);

  const absOffset = Math.abs(cam.x);
  const offsetMeters = Number(absOffset.toFixed(1));
  const offsetDirection: SeatViewStats["offsetDirection"] =
    offsetMeters < 0.2 ? "center" : cam.x < 0 ? "left" : "right";
  const offsetLabel =
    offsetDirection === "center"
      ? "Center"
      : `${offsetMeters} m ${offsetDirection}`;

  const tag = computeSeatTag(rowIndex, rowsCount, absOffset);
  const defaultVolume = computeSeatSoundVolume(distanceMeters);

  return {
    rowLetter,
    col,
    seatTypeLabel: isVip ? "VIP" : "Standard",
    distanceMeters,
    fovDegrees,
    offsetMeters,
    offsetDirection,
    offsetLabel,
    tag,
    defaultVolume,
  };
}
