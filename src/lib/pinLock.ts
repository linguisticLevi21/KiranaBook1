const PIN_PREFIX = "dukan_saathi_khata_pin_";

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Simple fallback hash if subtle is unavailable in insecure HTTP local dev
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return `fallback_${hash}`;
}

export function hasKhataPin(shopId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem(`${PIN_PREFIX}${shopId}`));
  } catch {
    return false;
  }
}

export async function setKhataPin(shopId: string, pin: string): Promise<void> {
  const hash = await sha256Hex(`${shopId}:${pin}`);
  window.localStorage.setItem(`${PIN_PREFIX}${shopId}`, hash);
}

export async function verifyKhataPin(
  shopId: string,
  pin: string,
): Promise<boolean> {
  const stored = window.localStorage.getItem(`${PIN_PREFIX}${shopId}`);
  if (!stored) return true;
  const candidate = await sha256Hex(`${shopId}:${pin}`);
  return stored === candidate;
}

export function clearKhataPin(shopId: string): void {
  try {
    window.localStorage.removeItem(`${PIN_PREFIX}${shopId}`);
  } catch {
    // Ignore storage error
  }
}
