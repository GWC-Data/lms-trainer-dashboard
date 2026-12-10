const DEVICE_ID_KEY = "tecq_device_id";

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

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") {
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
