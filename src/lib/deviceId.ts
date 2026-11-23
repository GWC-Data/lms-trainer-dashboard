const DEVICE_ID_KEY = "tecq_device_id";

/**
 * Retrieves an existing device ID or creates a persistent one in localStorage.
 * Used for authentication session integrity and OTP device binding.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") {
    return "ssr-device-node";
  }

  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = "dev_" + Math.random().toString(36).substring(2, 15) + "_" + Date.now().toString(36);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "fallback-device-session";
  }
}
