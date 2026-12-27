/**
 * Camera Management & Real-Time Video Streaming Utility
 * Handles initialization, permissions, device enumeration/switching,
 * track health monitoring, black-screen prevention, and automatic recovery.
 */

export const CAMERA_STATES = {
  INITIALIZING: 'initializing',
  PERMISSION_REQUIRED: 'permission_required',
  ACTIVE: 'active',
  DISCONNECTED: 'disconnected',
  PERMISSION_DENIED: 'permission_denied',
  UNAVAILABLE: 'unavailable',
  OCCUPIED: 'occupied',
  INTERRUPTED: 'interrupted',
  RECOVERY: 'recovery',
};

export const CAMERA_STATE_LABELS = {
  [CAMERA_STATES.INITIALIZING]: 'Initializing camera...',
  [CAMERA_STATES.PERMISSION_REQUIRED]: 'Camera permission required. Please allow access.',
  [CAMERA_STATES.ACTIVE]: 'Camera Active',
  [CAMERA_STATES.DISCONNECTED]: 'Camera disconnected. Reconnect your webcam.',
  [CAMERA_STATES.PERMISSION_DENIED]: 'Camera permission denied. Enable it in browser settings.',
  [CAMERA_STATES.UNAVAILABLE]: 'No camera device found or browser unsupported.',
  [CAMERA_STATES.OCCUPIED]: 'Camera is in use by another application.',
  [CAMERA_STATES.INTERRUPTED]: 'Camera feed interrupted.',
  [CAMERA_STATES.RECOVERY]: 'Recovering camera connection...',
};

/**
 * Attach a MediaStream to an HTMLVideoElement safely,
 * waiting for loadedmetadata and handling autoplay restrictions.
 */
export async function attachStreamToVideo(videoEl, stream) {
  if (!videoEl || !stream) return false;

  if (videoEl.srcObject !== stream) {
    videoEl.srcObject = stream;
  }

  videoEl.muted = true;
  videoEl.playsInline = true;

  if (videoEl.readyState < 1) {
    await new Promise((resolve) => {
      const onLoaded = () => {
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        resolve();
      };
      videoEl.addEventListener('loadedmetadata', onLoaded, { once: true });
      // Safety timeout so we never hang indefinitely
      setTimeout(resolve, 2000);
    });
  }

  try {
    await videoEl.play();
    return true;
  } catch (err) {
    // Autoplay might be blocked if not muted; ensure muted and retry once
    videoEl.muted = true;
    try {
      await videoEl.play();
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Enumerate available video input devices.
 */
export async function listVideoDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Classify getUserMedia errors into deterministic CAMERA_STATES.
 */
export function classifyCameraError(err) {
  const name = err?.name || '';
  const msg = String(err?.message || '').toLowerCase();

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || msg.includes('permission')) {
    return {
      state: CAMERA_STATES.PERMISSION_DENIED,
      message: 'Camera or microphone permission was denied. Please allow access in your browser settings and retry.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      state: CAMERA_STATES.UNAVAILABLE,
      message: 'No webcam device was detected. Please connect a working camera.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || msg.includes('in use') || msg.includes('occupied')) {
    return {
      state: CAMERA_STATES.OCCUPIED,
      message: 'Camera is currently occupied by another application (e.g., Zoom, Teams, OBS). Close it and retry.',
    };
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      state: CAMERA_STATES.UNAVAILABLE,
      message: 'Selected camera does not support the required video constraints.',
    };
  }
  return {
    state: CAMERA_STATES.UNAVAILABLE,
    message: err?.message || 'Unable to initialize camera.',
  };
}

/**
 * Request camera (and optionally microphone) stream with fallback constraints.
 */
export async function requestMediaStream({ deviceId = null, withAudio = true } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error('Camera API (getUserMedia) is not supported in this browser.'), {
      name: 'NotSupportedError',
    });
  }

  const videoConstraints = deviceId
    ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
    : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } };

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: withAudio,
    });
  } catch (err) {
    // Fallback to basic constraints if OverconstrainedError
    if (err?.name === 'OverconstrainedError' || err?.name === 'ConstraintNotSatisfiedError') {
      return await navigator.mediaDevices.getUserMedia({
        video: deviceId ? { deviceId: { ideal: deviceId } } : true,
        audio: withAudio,
      });
    }
    throw err;
  }
}
