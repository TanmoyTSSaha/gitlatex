"use client";

import { useMemo, useState } from "react";

export type FileTreeEntry = {
  path: string;
  type: "blob" | "tree";
};

type TreeNode = {
  name: string;
  path: string;
  type: "blob" | "tree";
  children: TreeNode[];
};

function buildTree(entries: FileTreeEntry[]): TreeNode[] {
  const root: TreeNode[] = [];
  const dirIndex = new Map<string, TreeNode>();

  const ensureDir = (dirPath: string): TreeNode => {
    const existing = dirIndex.get(dirPath);
    if (existing) return existing;

    const parts = dirPath.split("/");
    const name = parts[parts.length - 1]!;
    const node: TreeNode = {
      name,
      path: dirPath,
      type: "tree",
      children: [],
    };
    dirIndex.set(dirPath, node);

    if (parts.length === 1) {
      root.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join("/");
      ensureDir(parentPath).children.push(node);
    }
    return node;
  };

  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));

  for (const entry of sorted) {
    const parts = entry.path.split("/");
    if (entry.type === "tree") {
      ensureDir(entry.path);
      continue;
    }

    const name = parts[parts.length - 1]!;
    const fileNode: TreeNode = {
      name,
      path: entry.path,
      type: "blob",
      children: [],
    };

    if (parts.length === 1) {
      root.push(fileNode);
    } else {
      const parentPath = parts.slice(0, -1).join("/");
      ensureDir(parentPath).children.push(fileNode);
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "tree" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.children.length) sortNodes(node.children);
    }
  };
  sortNodes(root);
  return root;
}

function TreeItem(props: {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
}) {
  const { node, depth, selectedPath, onSelectFile } = props;
  const [open, setOpen] = useState(depth < 1);

  if (node.type === "blob") {
    const selected = selectedPath === node.path;
    return (
      <button
        type="button"
        className={`flex w-full items-center gap-1 truncate rounded-sm px-1 py-0.5 text-left text-xs ${
          selected
            ? "bg-zinc-200 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-50"
            : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        }`}
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
        onClick={() => onSelectFile(node.path)}
        title={node.path}
      >
        <span className="w-3 shrink-0" aria-hidden />
        <span className="truncate">{node.name}</span>
      </button>
    );
  }

  return (
    <div>
      <button
        type="button"
        className="flex w-full items-center gap-1 truncate rounded-sm px-1 py-0.5 text-left text-xs text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={node.path}
      >
        <span className="w-3 shrink-0 text-[10px] text-zinc-500" aria-hidden>
          {open ? "▾" : "▸"}
        </span>
        <span className="truncate font-medium">{node.name}</span>
      </button>
      {open &&
        node.children.map((child) => (
          <TreeItem
            key={child.path}
            node={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelectFile={onSelectFile}
          />
        ))}
    </div>
  );
}

export function FileTree(props: {
  entries: FileTreeEntry[];
  selectedPath?: string | null;
  onSelectFile: (path: string) => void;
}) {
  const tree = useMemo(() => buildTree(props.entries), [props.entries]);

  if (tree.length === 0) {
    return (
      <p className="px-2 py-3 text-xs text-zinc-500 dark:text-zinc-400">
        No files in this tree.
      </p>
    );
  }

  return (
    <nav className="overflow-auto py-1" aria-label="Repository file tree">
      {tree.map((node) => (
        <TreeItem
          key={node.path}
          node={node}
          depth={0}
          selectedPath={props.selectedPath ?? null}
          onSelectFile={props.onSelectFile}
        />
      ))}
    </nav>
  );
}
