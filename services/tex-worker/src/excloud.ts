/**
 * Minimal Excloud stop client for the TeX worker (idle auto-stop).
 * Paths match apps/web/lib/excloud.ts — override with EXCLOUD_VM_*_PATH if needed.
 */

const DEFAULT_BASE = "https://compute.excloud.in";
const DEFAULT_STOP_PATH = "/compute/stop";

function getToken(): string | undefined {
  return process.env.EXCLOUD_API_TOKEN || process.env.EXCLOUD_API_KEY;
}

function getVmId(): number | undefined {
  const raw = process.env.EXCLOUD_VM_ID;
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export async function stopExcloudVm(): Promise<void> {
  const token = getToken();
  const vmId = getVmId();
  if (!token || vmId == null) {
    throw new Error("Excloud VM env not configured");
  }
  const base = (process.env.EXCLOUD_COMPUTE_BASE_URL || DEFAULT_BASE).replace(
    /\/$/,
    "",
  );
  const path = process.env.EXCLOUD_VM_STOP_PATH || DEFAULT_STOP_PATH;
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ vm_id: vmId }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Excloud stop VM failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
}
