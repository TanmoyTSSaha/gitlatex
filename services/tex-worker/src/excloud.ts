/**
 * Excloud list + stop client for the TeX worker (idle auto-stop).
 * Looks up the VM by name (default gitlatex-compilation-vm).
 */

const DEFAULT_BASE = "https://compute.excloud.in";
const DEFAULT_LIST_PATH = "/compute/instances";
const DEFAULT_STOP_PATH = "/compute/stop";
export const DEFAULT_VM_NAME = "gitlatex-compilation-vm";

function getToken(): string | undefined {
  return process.env.EXCLOUD_API_TOKEN || process.env.EXCLOUD_API_KEY;
}

export function getVmName(): string {
  return process.env.EXCLOUD_VM_NAME?.trim() || DEFAULT_VM_NAME;
}

type ListedVm = {
  name: string;
  vmId: number;
  state: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

export function parseInstanceList(data: unknown): ListedVm[] {
  const obj = asRecord(data);
  const arr = Array.isArray(data)
    ? data
    : Array.isArray(obj?.items)
      ? obj.items
      : Array.isArray(obj?.vms)
        ? obj.vms
        : [];
  const out: ListedVm[] = [];
  for (const item of arr) {
    const rec = asRecord(item);
    if (!rec) continue;
    const name = String(rec.name ?? "");
    const state = String(rec.state ?? rec.status ?? "").toLowerCase();
    const vmId = Number(rec.vm_id ?? rec.id);
    if (!name || !Number.isFinite(vmId)) continue;
    out.push({ name, vmId, state });
  }
  return out;
}

export function pickAliveNamedVm(
  items: ListedVm[],
  name: string,
): ListedVm | undefined {
  return items.find((vm) => vm.name === name && !vm.state.includes("termin"));
}

type FetchLike = typeof fetch;

async function excloudFetch(
  path: string,
  init: RequestInit,
  fetchFn: FetchLike,
): Promise<Response> {
  const token = getToken();
  if (!token) {
    throw new Error("Excloud VM env not configured");
  }
  const base = (process.env.EXCLOUD_COMPUTE_BASE_URL || DEFAULT_BASE).replace(
    /\/$/,
    "",
  );
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  return fetchFn(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

export async function stopExcloudVm(fetchFn: FetchLike = fetch): Promise<void> {
  const listPath = process.env.EXCLOUD_VM_LIST_PATH || DEFAULT_LIST_PATH;
  const listRes = await excloudFetch(listPath, { method: "GET" }, fetchFn);
  if (!listRes.ok) {
    const text = await listRes.text().catch(() => "");
    throw new Error(
      `Excloud list VMs failed (${listRes.status}): ${text.slice(0, 500)}`,
    );
  }
  const items = parseInstanceList(await listRes.json());
  const found = pickAliveNamedVm(items, getVmName());
  if (!found) {
    throw new Error(`No Excloud VM named ${getVmName()} to stop`);
  }

  const stopPath = process.env.EXCLOUD_VM_STOP_PATH || DEFAULT_STOP_PATH;
  const res = await excloudFetch(
    stopPath,
    {
      method: "POST",
      body: JSON.stringify({ vm_id: found.vmId }),
    },
    fetchFn,
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Excloud stop VM failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
}
