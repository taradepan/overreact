// Turns PRIVACY.md into nodes the privacy page can render. The policy is the single source: the
// Chrome Web Store links to this page, so it must say exactly what the file says.
//
// Only the Markdown the policy uses is understood: "# " and "## " headings, "- " lists and
// paragraphs. Anything else stops the build instead of being shown wrongly.

import { readProjectFile } from "./project.ts";

export type PolicyNode = { type: "h1" | "h2" | "p"; text: string } | { type: "ul"; items: string[] };

const UNSUPPORTED = /^\s*(#{3,}|\||>|```|\d+\.\s)|\*\*|__|`|\]\(|<[a-z/!]/i;

export function parsePolicy(markdown: string): PolicyNode[] {
  const nodes: PolicyNode[] = [];
  let open: PolicyNode | null = null; // the paragraph or list that the next line may continue

  for (const [i, raw] of markdown.split("\n").entries()) {
    const line = raw.trim();
    if (UNSUPPORTED.test(raw)) throw new Error(`PRIVACY.md line ${i + 1}: unsupported syntax`);
    if (line === "") {
      open = null;
    } else if (line.startsWith("# ") || line.startsWith("## ")) {
      nodes.push({ type: line.startsWith("## ") ? "h2" : "h1", text: line.replace(/^#+\s+/, "") });
      open = null;
    } else if (line.startsWith("- ")) {
      if (open?.type !== "ul") nodes.push((open = { type: "ul", items: [] }));
      open.items.push(line.slice(2));
    } else if (open?.type === "ul") {
      open.items[open.items.length - 1] += ` ${line}`;
    } else if (open?.type === "p") {
      open.text += ` ${line}`;
    } else {
      nodes.push((open = { type: "p", text: line }));
    }
  }
  return nodes;
}

export const readPolicy = () => parsePolicy(readProjectFile("PRIVACY.md"));
