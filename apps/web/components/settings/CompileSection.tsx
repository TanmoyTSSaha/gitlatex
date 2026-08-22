"use client";

import { useState } from "react";
import type { UserSettings } from "@gitlatex/shared";
import { Card, CardBody } from "@/components/ui/Card";

export function CompileSection(props: { initialSettings: UserSettings }) {
  const [saveMode, setSaveMode] = useState(props.initialSettings.defaultSaveMode);
  const [openPr, setOpenPr] = useState(props.initialSettings.defaultOpenPr);
  const [engine, setEngine] = useState(props.initialSettings.compileEngine);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(patch: Partial<UserSettings>) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? `Save failed (${res.status})`);
      }
      setMessage("Saved");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardBody className="space-y-6">
        <div>
          <h2 className="text-lg font-medium text-zinc-50">Compile &amp; save</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Default compile and save behavior.
          </p>
        </div>

        <label className="block space-y-1">
          <span className="text-sm text-zinc-300">Default save mode</span>
          <select
            value={saveMode}
            onChange={async (e) => {
              const next = e.target.value as UserSettings["defaultSaveMode"];
              setSaveMode(next);
              if (next === "current_branch") {
                setOpenPr(false);
                await save({ defaultSaveMode: next, defaultOpenPr: false });
              } else {
                await save({ defaultSaveMode: next });
              }
            }}
            className="h-10 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-50"
          >
            <option value="current_branch">Commit to current branch</option>
            <option value="new_branch">Create new branch</option>
          </select>
        </label>

        {saveMode === "new_branch" && (
          <label className="flex items-center gap-3 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={openPr}
              onChange={async (e) => {
                const next = e.target.checked;
                setOpenPr(next);
                await save({ defaultOpenPr: next });
              }}
            />
            Open pull request by default
          </label>
        )}

        <label className="block space-y-1">
          <span className="text-sm text-zinc-300">Compile engine</span>
          <select
            value={engine}
            onChange={async (e) => {
              const next = e.target.value as UserSettings["compileEngine"];
              setEngine(next);
              await save({ compileEngine: next });
            }}
            className="h-10 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-50"
          >
            <option value="pdflatex">pdfLaTeX (default)</option>
            <option value="xelatex">XeLaTeX</option>
            <option value="lualatex">LuaLaTeX</option>
          </select>
          <p className="text-xs text-zinc-500">
            Engine selection is stored for future use; worker currently uses
            latexmk with pdfLaTeX.
          </p>
        </label>

        <label className="flex items-center gap-3 text-sm text-zinc-500">
          <input type="checkbox" checked={false} disabled />
          Auto-compile on save (coming soon)
        </label>

        {saving && <p className="text-xs text-zinc-500">Saving…</p>}
        {message && (
          <p className="text-xs text-zinc-400" role="status">
            {message}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
