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

  const indent = { paddingLeft: `${depth * 12 + 10}px` };

  if (node.type === "blob") {
    return (
      <button
        type="button"
        className="wo-row"
        aria-current={selectedPath === node.path}
        style={indent}
        onClick={() => onSelectFile(node.path)}
        title={node.path}
      >
        <span className="wo-chevron" aria-hidden />
        <span>{node.name}</span>
      </button>
    );
  }

  return (
    <div>
      <button
        type="button"
        className="wo-row"
        style={indent}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={node.path}
      >
        <span className="wo-chevron" aria-hidden>
          {open ? "▾" : "▸"}
        </span>
        <span>{node.name}</span>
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
      <p className="wo-note">
        No files in this tree.
      </p>
    );
  }

  return (
    <nav aria-label="Repository file tree">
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
