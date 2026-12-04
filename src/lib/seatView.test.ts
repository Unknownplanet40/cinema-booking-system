import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_FOV_DEG,
  MAX_PITCH_RAD,
  MAX_YAW_RAD,
  MAX_ZOOM_FOV_DEG,
  MIN_FOV_DEG,
  MIN_PITCH_RAD,
  MIN_ZOOM_FOV_DEG,
  clampLookAngles,
  clampZoomFov,
  computeCenterAisleX,
  computeDefaultCameraFov,
  computeRoomDimensions,
  computeScreenDimensions,
  computeSeatCameraPosition,
  computeSeatGridPosition,
  computeSeatLookDirection,
  computeSeatSoundVolume,
  computeSeatViewStats,
  getSeatSpacing,
  sortSeatCodes,
} from "./seatView";

test("computeSeatGridPosition includes center aisle gap matching the 2D seat map", () => {
  const spacing = getSeatSpacing("4DX");
  const f4 = computeSeatGridPosition(5, 4, 10, "4DX");
  const f5 = computeSeatGridPosition(5, 5, 10, "4DX");
  const f6 = computeSeatGridPosition(5, 6, 10, "4DX");
  const f1 = computeSeatGridPosition(5, 1, 10, "4DX");
  const f10 = computeSeatGridPosition(5, 10, 10, "4DX");

  // Same-block gap equals seatSpacing
  assert.ok(Math.abs((f5.x - f4.x) - spacing.seatSpacing) < 1e-9);
  // Across-aisle gap (F5 -> F6 in 10-col hall) equals seatSpacing + aisleGap
  assert.ok(
    Math.abs((f6.x - f5.x) - (spacing.seatSpacing + spacing.aisleGap)) < 1e-9
  );
  // Symmetric around x = 0 for even column count
  assert.ok(Math.abs(f1.x + f10.x) < 1e-9);
  assert.ok(Math.abs(computeCenterAisleX(10, "4DX")) < 1e-9);
  // F5 is left of aisle, F6 is right of aisle
  assert.ok(f5.x < 0 && f6.x > 0);
});

test("computeSeatCameraPosition places F8 higher and further back than A1", () => {
  const a1 = computeSeatCameraPosition("A1", 12, "Standard");
  const f8 = computeSeatCameraPosition("F8", 12, "Standard");

  assert.ok(f8.y > a1.y);
  assert.ok(f8.z > a1.z);
  assert.ok(a1.x < 0);
  assert.ok(f8.x > 0);
});

test("computeSeatCameraPosition uses wider spacing for Lounge Recliners", () => {
  const std = computeSeatCameraPosition("F12", 12, "Standard");
  const lounge = computeSeatCameraPosition("F12", 12, "Lounge Recliners");

  assert.ok(lounge.x > std.x);
  assert.ok(lounge.z > std.z);
  assert.equal(lounge.y, std.y);
});

test("computeSeatLookDirection produces level horizon (dy=0, dz=-1) at zero yaw/pitch", () => {
  const dir = computeSeatLookDirection(0, 0);
  assert.equal(dir.dx, 0);
  assert.equal(dir.dy, 0);
  assert.equal(dir.dz, -1);
});

test("clampLookAngles restricts yaw to +/-60 deg and pitch to -15/+20 deg", () => {
  const clampedHigh = clampLookAngles(Math.PI, Math.PI);
  assert.ok(Math.abs(clampedHigh.yawRad - MAX_YAW_RAD) < 1e-9);
  assert.ok(Math.abs(clampedHigh.pitchRad - MAX_PITCH_RAD) < 1e-9);

  const clampedLow = clampLookAngles(-Math.PI, -Math.PI);
  assert.ok(Math.abs(clampedLow.yawRad + MAX_YAW_RAD) < 1e-9);
  assert.ok(Math.abs(clampedLow.pitchRad - MIN_PITCH_RAD) < 1e-9);
});

test("computeScreenDimensions produces wide screen fitting inside room", () => {
  const { roomWidth } = computeRoomDimensions(7, 10, "4DX");
  const screen = computeScreenDimensions(roomWidth, "4DX");

  assert.ok(screen.width >= 14.5);
  assert.ok(screen.width < roomWidth);
  assert.ok(screen.height >= 5.5);
});

test("computeSeatViewStats gives distinct distance, FOV, offset, tag, and volume for F8 vs A1", () => {
  const a1 = computeSeatViewStats("A1", 8, 12, "Standard", false);
  const f8 = computeSeatViewStats("F8", 8, 12, "Standard", true);
  const f1 = computeSeatViewStats("F1", 8, 12, "Standard", true);

  assert.ok(f8.distanceMeters > a1.distanceMeters);
  assert.ok(a1.fovDegrees >= MIN_FOV_DEG && a1.fovDegrees <= MAX_FOV_DEG);
  assert.ok(f8.fovDegrees >= MIN_FOV_DEG && f8.fovDegrees <= MAX_FOV_DEG);
  assert.ok(a1.fovDegrees > f8.fovDegrees);
  assert.notEqual(a1.offsetDirection, f8.offsetDirection);
  assert.equal(a1.tag, "UP CLOSE");
  assert.equal(f8.tag, "SWEET SPOT");
  assert.equal(f1.tag, "FULL PICTURE");
  assert.ok(a1.defaultVolume > f8.defaultVolume);
});

test("computeSeatSoundVolume falls monotonically with distance and stays clamped", () => {
  const near = computeSeatSoundVolume(6);
  const mid = computeSeatSoundVolume(12);
  const far = computeSeatSoundVolume(22);

  assert.ok(near > mid);
  assert.ok(mid > far);
  assert.equal(computeSeatSoundVolume(0), 100);
  assert.equal(computeSeatSoundVolume(40), 35);
});

test("computeDefaultCameraFov and clampZoomFov stay within 40-85 deg", () => {
  const sweetFov = computeDefaultCameraFov(13.5, 16, 16 / 9);
  const closeFov = computeDefaultCameraFov(5.5, 16, 16 / 9);
  const farFov = computeDefaultCameraFov(30, 16, 16 / 9);

  assert.ok(sweetFov >= MIN_ZOOM_FOV_DEG && sweetFov <= MAX_ZOOM_FOV_DEG);
  assert.ok(closeFov >= sweetFov);
  assert.ok(farFov <= sweetFov);
  assert.equal(clampZoomFov(10), MIN_ZOOM_FOV_DEG);
  assert.equal(clampZoomFov(120), MAX_ZOOM_FOV_DEG);
});

test("sortSeatCodes orders by row letter then numeric column and deduplicates", () => {
  assert.deepEqual(
    sortSeatCodes(["F10", "F2", "A12", "A2", "f2", "B5"]),
    ["A2", "A12", "B5", "F2", "F10"]
  );
});
