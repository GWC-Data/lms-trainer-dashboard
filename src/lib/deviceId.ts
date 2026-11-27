const DEVICE_ID_KEY = "tecq_device_id";

// Used only when localStorage is unavailable (blocked storage / private mode).
// It lives for the life of this tab, so it is never shared with another user
// or browser — a constant fallback would make unrelated browsers look like one
// device to the backend's active-device limit.
let memoryDeviceId: string | null = null;

const generateDeviceId = (): string => {
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (c && typeof c.randomUUID === "function") return "dev_" + c.randomUUID();
  if (c && typeof c.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    return "dev_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return "dev_" + Math.random().toString(36).substring(2, 15) + "_" + Date.now().toString(36);
};

/**
 * Backend contract: `deviceId` is a string of 6–128 characters sent with
 * POST /auth/login, /auth/verify-otp and /auth/resend-otp. A device already
 * holding a live session is not counted as a new device, so the same id must be
 * reused across logins and reloads. It is generated once and kept in
 * localStorage; an id stored by an earlier version is kept as is.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") {
    // Never sent to the backend: login runs in the browser only.
    return "ssr-device-node";
  }

  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.length < 6 || id.length > 128) {
      id = generateDeviceId();
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    if (!memoryDeviceId) memoryDeviceId = generateDeviceId();
    return memoryDeviceId;
  }
}
