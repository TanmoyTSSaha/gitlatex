/**
 * Cloud-init user_data for a first-boot GitLaTeX TeX worker VM.
 * Clones the repo, installs Node 22 + TeX Live, then starts a systemd unit.
 */

export type WorkerUserDataInput = {
  gitUrl: string;
  gitRef: string;
  gitToken?: string;
  redisUrl: string;
  databaseUrl: string;
  blobToken: string;
  excloudToken: string;
  vmName: string;
  idleStopMs?: string;
};

function envFileLine(key: string, value: string): string {
  const cleaned = value.replace(/\r?\n/g, "");
  const escaped = cleaned.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `${key}="${escaped}"`;
}

function cloneUrl(gitUrl: string, gitToken?: string): string {
  if (!gitToken) return gitUrl;
  const parsed = new URL(gitUrl);
  parsed.username = "x-access-token";
  parsed.password = gitToken;
  return parsed.toString();
}

export function buildWorkerUserData(input: WorkerUserDataInput): string {
  const idle = input.idleStopMs || "600000";
  const envBody = [
    envFileLine("REDIS_URL", input.redisUrl),
    envFileLine("DATABASE_URL", input.databaseUrl),
    envFileLine("BLOB_READ_WRITE_TOKEN", input.blobToken),
    envFileLine("EXCLOUD_API_TOKEN", input.excloudToken),
    envFileLine("EXCLOUD_VM_NAME", input.vmName),
    envFileLine("WORKER_IDLE_STOP_MS", idle),
    "COMPILE_TIMEOUT_MS=120000",
    "COMPILE_TMP_ROOT=/tmp/compile",
  ].join("\n");

  const repoUrl = cloneUrl(input.gitUrl, input.gitToken);

  return `#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get install -y --no-install-recommends git curl ca-certificates

curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y --no-install-recommends nodejs

mkdir -p /opt/gitlatex
if [ ! -d /opt/gitlatex/repo/.git ]; then
  git clone --depth 1 --branch ${JSON.stringify(input.gitRef)} ${JSON.stringify(repoUrl)} /opt/gitlatex/repo
fi

# The linked shared package resolves its imports from its own folder.
(cd /opt/gitlatex/repo/packages/shared && npm install --omit=dev)

cd /opt/gitlatex/repo/services/tex-worker
node -e "const fs=require('fs'); const p=require('./package.json'); p.dependencies['@gitlatex/shared']='file:../../packages/shared'; fs.writeFileSync('package.json', JSON.stringify(p,null,2));"
npm install --omit=dev

cat >/opt/gitlatex/worker.env <<'GITLATEX_ENV_EOF'
${envBody}
GITLATEX_ENV_EOF
chmod 600 /opt/gitlatex/worker.env

cat >/etc/systemd/system/gitlatex-tex-worker.service <<'UNIT'
[Unit]
Description=GitLaTeX TeX worker
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/gitlatex/repo/services/tex-worker
EnvironmentFile=/opt/gitlatex/worker.env
ExecStart=/usr/bin/npx tsx src/worker.ts
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT

# TeX Live is large (10-20+ minutes). Install it before the worker starts: jobs wait
# in Redis meanwhile, and the worker's idle stop cannot power off a half-done install.
apt-get install -y --no-install-recommends texlive-full latexmk >/var/log/gitlatex-texlive.log 2>&1

systemctl daemon-reload
systemctl enable --now gitlatex-tex-worker.service
`;
}
