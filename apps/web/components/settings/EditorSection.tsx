"use client";

import { useState } from "react";
import type { UserSettings } from "@gitlatex/shared";
import { Card, CardBody } from "@/components/ui/Card";

export function EditorSection(props: { initialSettings: UserSettings }) {
  const [fontSize, setFontSize] = useState(props.initialSettings.editorFontSize);
  const [wordWrap, setWordWrap] = useState(props.initialSettings.editorWordWrap);
  const [minimap, setMinimap] = useState(props.initialSettings.editorMinimap);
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
          <h2 className="text-lg font-medium text-zinc-50">Editor</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Monaco editor preferences.
          </p>
        </div>

        <label className="block space-y-2">
          <span className="text-sm text-zinc-300">
            Font size: {fontSize}px
          </span>
          <input
            type="range"
            min={10}
            max={24}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            onMouseUp={(e) =>
              save({ editorFontSize: Number((e.target as HTMLInputElement).value) })
            }
            onTouchEnd={(e) =>
              save({ editorFontSize: Number((e.target as HTMLInputElement).value) })
            }
            className="w-full"
          />
        </label>

        <label className="flex items-center gap-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={wordWrap}
            onChange={async (e) => {
              const next = e.target.checked;
              setWordWrap(next);
              await save({ editorWordWrap: next });
            }}
          />
          Word wrap
        </label>

        <label className="flex items-center gap-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={minimap}
            onChange={async (e) => {
              const next = e.target.checked;
              setMinimap(next);
              await save({ editorMinimap: next });
            }}
          />
          Show minimap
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
