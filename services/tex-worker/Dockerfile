# TeX Live + Node worker for GitLaTeX compiles.
# Image is large (full TeX Live). Prefer texlive/texlive:latest-small later if needed.
FROM texlive/texlive:latest

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates git \
  && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
  && apt-get install -y --no-install-recommends nodejs \
  && rm -rf /var/lib/apt/lists/*

# Shared package (file: dep for Docker; workspace:* used locally via pnpm)
COPY packages/shared /packages/shared
COPY services/tex-worker/package.json ./
RUN cd /packages/shared && npm install --omit=dev
RUN node -e "const p=require('./package.json'); p.dependencies['@gitlatex/shared']='file:../packages/shared'; require('fs').writeFileSync('package.json', JSON.stringify(p,null,2));" \
  && npm install --omit=dev

COPY services/tex-worker/src ./src

ENV COMPILE_TMP_ROOT=/tmp/compile
CMD ["npx", "tsx", "src/worker.ts"]
