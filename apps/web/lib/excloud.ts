/**
 * Excloud Compute REST client for on-demand TeX worker VM start.
 *
 * Assumed paths (from https://compute.excloud.in/openapi — override via env if needed):
 *   GET  {base}{EXCLOUD_VM_GET_PATH}   default /compute/{id}
 *   POST {base}{EXCLOUD_VM_START_PATH} default /compute/start  body: { vm_id }
 *   POST {base}{EXCLOUD_VM_STOP_PATH}  default /compute/stop   body: { vm_id }
 *
 * Auth: Authorization: Bearer <EXCLOUD_API_TOKEN | EXCLOUD_API_KEY>
 * Docs: https://excloud.dev/docs/api/
 */

const DEFAULT_BASE = "https://compute.excloud.in";
const DEFAULT_GET_PATH = "/compute/{id}";
const DEFAULT_START_PATH = "/compute/start";
const DEFAULT_STOP_PATH = "/compute/stop";

/** Max time to block compile enqueue while polling for running. */
const DEFAULT_ENSURE_BUDGET_MS = 15_000;
const POLL_INTERVAL_MS = 1_500;

export type VmState =
  | "running"
  | "stopped"
  | "stopping"
  | "starting"
  | "pending"
  | "terminated"
  | "error"
  | "unknown";

export type VmStatus = {
  vmId: number;
  state: VmState;
  rawState: string;
};

function getToken(): string | undefined {
  return process.env.EXCLOUD_API_TOKEN || process.env.EXCLOUD_API_KEY;
}

function getVmId(): number | undefined {
  const raw = process.env.EXCLOUD_VM_ID;
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function getBaseUrl(): string {
  return (process.env.EXCLOUD_COMPUTE_BASE_URL || DEFAULT_BASE).replace(
    /\/$/,
    "",
  );
}

function expandPath(template: string, id: number): string {
  return template.replaceAll("{id}", String(id));
}

function normalizeState(raw: string | undefined | null): VmState {
  const s = (raw || "").trim().toLowerCase();
  if (
    s === "running" ||
    s === "stopped" ||
    s === "stopping" ||
    s === "starting" ||
    s === "pending" ||
    s === "terminated" ||
    s === "error"
  ) {
    return s;
  }
  // Excloud OpenAPI examples use UPPERCASE variants like STARTING
  if (s.includes("run")) return "running";
  if (s.includes("stop") && s.includes("ing")) return "stopping";
  if (s.includes("stop")) return "stopped";
  if (s.includes("start")) return "starting";
  if (s.includes("pend")) return "pending";
  if (s.includes("termin")) return "terminated";
  if (s.includes("err")) return "error";
  return "unknown";
}

function authHeaders(): HeadersInit {
  const token = getToken();
  if (!token) {
    throw new Error("EXCLOUD_API_TOKEN (or EXCLOUD_API_KEY) is not set");
  }
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

async function excloudFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const url = `${getBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  return fetch(url, {
    ...init,
    headers: {
      ...authHeaders(),
      ...(init?.headers || {}),
    },
  });
}

function parseVmPayload(data: unknown, fallbackId: number): VmStatus {
  const obj = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const nested =
    obj.vm && typeof obj.vm === "object"
      ? (obj.vm as Record<string, unknown>)
      : obj;
  const rawState = String(
    nested.state ?? nested.status ?? obj.state ?? obj.status ?? "",
  );
  const vmIdRaw = nested.vm_id ?? nested.id ?? obj.vm_id ?? fallbackId;
  const vmId = Number(vmIdRaw);
  return {
    vmId: Number.isFinite(vmId) ? vmId : fallbackId,
    state: normalizeState(rawState),
    rawState,
  };
}

export async function getVmStatus(vmId = getVmId()): Promise<VmStatus> {
  if (vmId == null) {
    throw new Error("EXCLOUD_VM_ID is not set");
  }
  const template = process.env.EXCLOUD_VM_GET_PATH || DEFAULT_GET_PATH;
  const path = expandPath(template, vmId);
  const res = await excloudFetch(path, { method: "GET" });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Excloud get VM failed (${res.status}): ${text.slice(0, 500)}`);
  }
  const data = await res.json();
  return parseVmPayload(data, vmId);
}

export async function startVm(vmId = getVmId()): Promise<VmStatus> {
  if (vmId == null) {
    throw new Error("EXCLOUD_VM_ID is not set");
  }
  const path = process.env.EXCLOUD_VM_START_PATH || DEFAULT_START_PATH;
  const res = await excloudFetch(path, {
    method: "POST",
    body: JSON.stringify({ vm_id: vmId }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Excloud start VM failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
  const data = await res.json().catch(() => ({}));
  return parseVmPayload(data, vmId);
}

export async function stopVm(vmId = getVmId()): Promise<VmStatus> {
  if (vmId == null) {
    throw new Error("EXCLOUD_VM_ID is not set");
  }
  const path = process.env.EXCLOUD_VM_STOP_PATH || DEFAULT_STOP_PATH;
  const res = await excloudFetch(path, {
    method: "POST",
    body: JSON.stringify({ vm_id: vmId }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Excloud stop VM failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
  const data = await res.json().catch(() => ({}));
  return parseVmPayload(data, vmId);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type EnsureWorkerRunningResult = {
  skipped: boolean;
  started: boolean;
  state: VmState | "skipped";
  message: string;
};

/**
 * Ensure the TeX worker VM is running (or start has been kicked off).
 * Does not block compile enqueue more than ~15s — returns after kick-off if still pending.
 * No-op when EXCLOUD_VM_ID / token are missing (local dev).
 */
export async function ensureWorkerRunning(opts?: {
  budgetMs?: number;
  fetchStatus?: typeof getVmStatus;
  start?: typeof startVm;
  now?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
}): Promise<EnsureWorkerRunningResult> {
  const token = getToken();
  const vmId = getVmId();
  if (!token || vmId == null) {
    return {
      skipped: true,
      started: false,
      state: "skipped",
      message: "Excloud VM env not configured; skipping auto-start",
    };
  }

  const budgetMs = opts?.budgetMs ?? DEFAULT_ENSURE_BUDGET_MS;
  const fetchStatus = opts?.fetchStatus ?? getVmStatus;
  const start = opts?.start ?? startVm;
  const now = opts?.now ?? Date.now;
  const sleepFn = opts?.sleepFn ?? sleep;

  const deadline = now() + budgetMs;
  let status = await fetchStatus(vmId);
  let started = false;

  if (status.state === "running") {
    return {
      skipped: false,
      started: false,
      state: "running",
      message: "VM already running",
    };
  }

  if (
    status.state === "stopped" ||
    status.state === "stopping" ||
    status.state === "unknown" ||
    status.state === "error"
  ) {
    // If stopping, still request start — API may reject; caller logs and job waits in Redis.
    status = await start(vmId);
    started = true;
  }

  while (now() < deadline) {
    if (status.state === "running") {
      return {
        skipped: false,
        started,
        state: "running",
        message: started ? "VM started and running" : "VM running",
      };
    }
    await sleepFn(POLL_INTERVAL_MS);
    status = await fetchStatus(vmId);
  }

  return {
    skipped: false,
    started,
    state: status.state,
    message: `VM start kicked off; current state=${status.state} (not waiting further)`,
  };
}
