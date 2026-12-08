export const MIN_CAMERA_ZOOM = 1.0;
export const MAX_CAMERA_ZOOM = 20.0;
export const BASE_CAMERA_FOV_DEG = 72;
export const ZOOM_HOLD_RATE_PER_SEC = 1.28;
export const ZOOM_TAP_STEP = 0.14;
export const ZOOM_SMOOTH_RATE = 11.5;

export interface CameraZoomState {
  targetZoom: number;
  currentZoom: number;
}

export interface CameraZoomInput {
  zoomInHeld: boolean;
  zoomOutHeld: boolean;
}

function clampZoom(v: number): number {
  if (!Number.isFinite(v)) return MIN_CAMERA_ZOOM;
  return Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, v));
}

export function createInitialCameraZoomState(): CameraZoomState {
  return {
    targetZoom: MIN_CAMERA_ZOOM,
    currentZoom: MIN_CAMERA_ZOOM,
  };
}

export function nudgeCameraZoom(state: CameraZoomState, delta: number): void {
  if (!Number.isFinite(delta) || delta === 0) return;
  state.targetZoom = clampZoom(state.targetZoom * Math.exp(delta * 1.35));
}

export function stepCameraZoom(
  state: CameraZoomState,
  input: CameraZoomInput,
  rawDt: number,
): CameraZoomState {
  const dt = Math.max(0, Math.min(0.4, rawDt));
  const dir = (input.zoomInHeld ? 1 : 0) - (input.zoomOutHeld ? 1 : 0);

  if (dir !== 0 && dt > 0) {
    state.targetZoom = clampZoom(
      state.targetZoom * Math.exp(dir * ZOOM_HOLD_RATE_PER_SEC * dt),
    );
  }

  state.targetZoom = clampZoom(state.targetZoom);
  const blend = dt > 0 ? 1 - Math.exp(-ZOOM_SMOOTH_RATE * dt) : 0;
  const logCur = Math.log(Math.max(MIN_CAMERA_ZOOM, state.currentZoom));
  const logTgt = Math.log(Math.max(MIN_CAMERA_ZOOM, state.targetZoom));
  state.currentZoom = clampZoom(Math.exp(logCur + (logTgt - logCur) * blend));

  if (Math.abs(state.targetZoom - state.currentZoom) < 0.0004 * state.targetZoom) {
    state.currentZoom = state.targetZoom;
  }

  return state;
}

export function zoomMultiplierToNormalizedLevel(zoomMultiplier: number): number {
  const z = clampZoom(zoomMultiplier);
  if (z <= MIN_CAMERA_ZOOM) return 0;
  // Lower hands smoothly out of telephoto FOV between 1x and 4.5x and keep lowered through 20x
  return Math.min(1, Math.max(0, Math.log(z) / Math.log(4.5)));
}

/**
 * Computes exact vertical FOV (deg) corresponding to optical magnification zoomMultiplier (1x..20x).
 * Formula: fov = 2 * atan(tan(baseFov / 2) / zoomMultiplier).
 */
export function zoomMultiplierToFovDeg(
  zoomMultiplier: number,
  baseFovDeg = BASE_CAMERA_FOV_DEG,
): number {
  const z = clampZoom(zoomMultiplier);
  const halfBaseRad = ((baseFovDeg * Math.PI) / 180) * 0.5;
  const zoomedHalfRad = Math.atan(Math.tan(halfBaseRad) / z);
  return (zoomedHalfRad * 2 * 180) / Math.PI;
}

export function computeZoomSensitivityMultiplier(zoomMultiplier: number): number {
  const z = clampZoom(zoomMultiplier);
  return 1 / z;
}
