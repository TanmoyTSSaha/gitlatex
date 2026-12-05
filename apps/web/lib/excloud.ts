/**
 * Excloud Compute REST client.
 *
 * Paths (https://compute.excloud.in/openapi — override via env if needed):
 *   GET  /compute/instances
 *   GET  /compute/{id}
 *   POST /compute/create
 *   POST /compute/start  body: { vm_id }
 *   POST /compute/stop   body: { vm_id }
 *
 * Auth: Authorization: Bearer <EXCLOUD_API_TOKEN | EXCLOUD_API_KEY>
 * Docs: https://excloud.dev/docs/api/
 */

import { buildWorkerUserData } from "./worker-user-data";

const DEFAULT_BASE = "https://compute.excloud.in";
const DEFAULT_GET_PATH = "/compute/{id}";
const DEFAULT_LIST_PATH = "/compute/instances";
const DEFAULT_CREATE_PATH = "/compute/create";
const DEFAULT_START_PATH = "/compute/start";
const DEFAULT_STOP_PATH = "/compute/stop";

/** Max time to block compile enqueue while polling for running. */
const DEFAULT_ENSURE_BUDGET_MS = 15_000;
const POLL_INTERVAL_MS = 1_500;

export const DEFAULT_VM_NAME = "gitlatex-compilation-vm";
export const DEFAULT_ZONE_ID = 1;
export const DEFAULT_SUBNET_ID = 1041;
export const DEFAULT_IMAGE_ID = 10;
export const DEFAULT_INSTANCE_TYPE = "m1a.large";
export const DEFAULT_DISK_GIB = 40;
export const DEFAULT_WORKER_GIT_URL =
  "https://github.com/TanmoyTSSaha/gitlatex.git";
export const DEFAULT_WORKER_GIT_REF = "master";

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

export type ListedVm = VmStatus & {
  name: string;
};

function getToken(): string | undefined {
  return process.env.EXCLOUD_API_TOKEN || process.env.EXCLOUD_API_KEY;
}

export function getVmName(): string {
  const raw = process.env.EXCLOUD_VM_NAME?.trim();
  return raw || DEFAULT_VM_NAME;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error(`${name} must be a number`);
  }
  return n;
}

function envFlag(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (!raw) return fallback;
  return !/^(0|false|no)$/i.test(raw.trim());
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

export function normalizeState(raw: string | undefined | null): VmState {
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
    signal: AbortSignal.timeout(15_000),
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
    const rawState = String(rec.state ?? rec.status ?? "");
    const vmId = Number(rec.vm_id ?? rec.id);
    if (!name || !Number.isFinite(vmId)) continue;
    out.push({
      name,
      vmId,
      state: normalizeState(rawState),
      rawState,
    });
  }
  return out;
}

export function pickAliveNamedVm(
  items: ListedVm[],
  name: string,
): ListedVm | undefined {
  return items.find((vm) => vm.name === name && vm.state !== "terminated");
}

export function isCreateNameConflict(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /409|already exists|duplicate|name.*taken|conflict/i.test(msg);
}

export async function listVms(): Promise<ListedVm[]> {
  const path = process.env.EXCLOUD_VM_LIST_PATH || DEFAULT_LIST_PATH;
  const res = await excloudFetch(path, { method: "GET" });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Excloud list VMs failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
  const data = await res.json();
  return parseInstanceList(data);
}

export async function getVmStatus(vmId: number): Promise<VmStatus> {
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

export async function startVm(vmId: number): Promise<VmStatus> {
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

export async function stopVm(vmId: number): Promise<VmStatus> {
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

function requireCreateEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

export function resolveWorkerGitUrl(): string {
  const explicit = process.env.EXCLOUD_WORKER_GIT_URL?.trim();
  if (explicit) return explicit;
  const owner = process.env.VERCEL_GIT_REPO_OWNER?.trim();
  const slug = process.env.VERCEL_GIT_REPO_SLUG?.trim();
  if (owner && slug) {
    return `https://github.com/${owner}/${slug}.git`;
  }
  return DEFAULT_WORKER_GIT_URL;
}

export function resolveWorkerGitRef(): string {
  return (
    process.env.EXCLOUD_WORKER_GIT_REF?.trim() ||
    process.env.VERCEL_GIT_COMMIT_REF?.trim() ||
    DEFAULT_WORKER_GIT_REF
  );
}

export function buildCreatePayload(userData: string): Record<string, unknown> {
  const zoneId = envInt("EXCLOUD_ZONE_ID", DEFAULT_ZONE_ID);
  const payload: Record<string, unknown> = {
    name: getVmName(),
    zone_id: zoneId,
    subnet_id: envInt("EXCLOUD_SUBNET_ID", DEFAULT_SUBNET_ID),
    image_id: envInt("EXCLOUD_IMAGE_ID", DEFAULT_IMAGE_ID),
    instance_type:
      process.env.EXCLOUD_INSTANCE_TYPE?.trim() || DEFAULT_INSTANCE_TYPE,
    allocate_public_ipv4: envFlag("EXCLOUD_ALLOCATE_PUBLIC_IPV4", true),
    root_volume: {
      zone_id: zoneId,
      size_gib: envInt("EXCLOUD_DISK_GIB", DEFAULT_DISK_GIB),
    },
    user_data: userData,
  };
  const ssh = process.env.EXCLOUD_SSH_PUBKEY?.trim();
  if (ssh) payload.ssh_pubkey = ssh;
  return payload;
}

export function resolveWorkerUserDataInput(): Parameters<
  typeof buildWorkerUserData
>[0] {
  const token = getToken();
  if (!token) {
    throw new Error("EXCLOUD_API_TOKEN (or EXCLOUD_API_KEY) is not set");
  }
  const databaseUrl =
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL (or POSTGRES_URL) is not set");
  }
  return {
    gitUrl: resolveWorkerGitUrl(),
    gitRef: resolveWorkerGitRef(),
    gitToken: process.env.EXCLOUD_WORKER_GIT_TOKEN?.trim() || undefined,
    redisUrl: requireCreateEnv("REDIS_URL"),
    databaseUrl,
    blobToken: requireCreateEnv("BLOB_READ_WRITE_TOKEN"),
    excloudToken: token,
    vmName: getVmName(),
    idleStopMs:
      process.env.WORKER_IDLE_STOP_MS ||
      process.env.EXCLOUD_IDLE_STOP_MS ||
      "600000",
  };
}

export async function createVm(): Promise<VmStatus> {
  const userData = buildWorkerUserData(resolveWorkerUserDataInput());
  const path = process.env.EXCLOUD_VM_CREATE_PATH || DEFAULT_CREATE_PATH;
  const res = await excloudFetch(path, {
    method: "POST",
    body: JSON.stringify(buildCreatePayload(userData)),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Excloud create VM failed (${res.status}): ${text.slice(0, 500)}`,
    );
  }
  const data = await res.json().catch(() => ({}));
  return parseVmPayload(data, 0);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type EnsureWorkerRunningResult = {
  skipped: boolean;
  started: boolean;
  created?: boolean;
  state: VmState | "skipped";
  message: string;
};

/**
 * Find gitlatex-compilation-vm (or EXCLOUD_VM_NAME), start it if stopped,
 * or create it when missing. Throws if the API token is unset.
 * Does not block more than ~15s waiting for RUNNING after start.
 * Create returns immediately (first TeX install is long).
 */
export async function ensureWorkerRunning(opts?: {
  budgetMs?: number;
  fetchStatus?: typeof getVmStatus;
  start?: typeof startVm;
  listVms?: typeof listVms;
  createVm?: typeof createVm;
  now?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
}): Promise<EnsureWorkerRunningResult> {
  if (!getToken()) {
    throw new Error("EXCLOUD_API_TOKEN (or EXCLOUD_API_KEY) is not set");
  }

  const budgetMs = opts?.budgetMs ?? DEFAULT_ENSURE_BUDGET_MS;
  const fetchStatus = opts?.fetchStatus ?? getVmStatus;
  const start = opts?.start ?? startVm;
  const list = opts?.listVms ?? listVms;
  const create = opts?.createVm ?? createVm;
  const now = opts?.now ?? Date.now;
  const sleepFn = opts?.sleepFn ?? sleep;
  const name = getVmName();

  let found = pickAliveNamedVm(await list(), name);

  if (!found) {
    try {
      const created = await create();
      return {
        skipped: false,
        started: true,
        created: true,
        state: created.state,
        message: `VM create kicked off; current state=${created.state}`,
      };
    } catch (err) {
      if (!isCreateNameConflict(err)) throw err;
      found = pickAliveNamedVm(await list(), name);
      if (!found) throw err;
    }
  }

  if (found.state === "running") {
    return {
      skipped: false,
      started: false,
      state: "running",
      message:
        "VM is RUNNING. The TeX worker starts only after cloud-init installs Node; TeX Live can still take 10–20+ minutes. Preview appears when a job leaves queued.",
    };
  }

  let status: VmStatus = found;
  let started = false;
  if (
    found.state === "stopped" ||
    found.state === "stopping" ||
    found.state === "unknown" ||
    found.state === "error"
  ) {
    status = await start(found.vmId);
    started = true;
  }

  const deadline = now() + budgetMs;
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
    status = await fetchStatus(found.vmId);
  }

  return {
    skipped: false,
    started,
    state: status.state,
    message: `VM start kicked off; current state=${status.state} (not waiting further)`,
  };
}
