"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface SafeMarkdownProps {
  content: string;
  className?: string;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match **bold** or *italic* safely without dangerouslySetInnerHTML
  const tokenRe = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
    idx += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function SafeMarkdown({ content, className }: SafeMarkdownProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4
          key={`b-${blockKey++}`}
          className="text-[16px] font-semibold leading-[1.55] text-[var(--text-primary)] mt-3 first:mt-0"
        >
          {renderInline(trimmed.slice(4), `h3-${blockKey}`)}
        </h4>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3
          key={`b-${blockKey++}`}
          className="text-[18px] font-semibold leading-[1.55] text-[var(--text-primary)] mt-4 first:mt-0"
        >
          {renderInline(trimmed.slice(3), `h2-${blockKey}`)}
        </h3>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("# ")) {
      blocks.push(
        <h2
          key={`b-${blockKey++}`}
          className="text-[20px] font-semibold leading-[1.5] text-[var(--text-primary)] mt-4 first:mt-0"
        >
          {renderInline(trimmed.slice(2), `h1-${blockKey}`)}
        </h2>
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const items: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))
      ) {
        items.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <ul
          key={`b-${blockKey++}`}
          className="list-disc pl-5 flex flex-col gap-1.5 text-[14px] leading-[1.7] text-[var(--text-primary)]"
        >
          {items.map((item, idx) => (
            <li key={`li-${blockKey}-${idx}`}>
              {renderInline(item, `ul-${blockKey}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`b-${blockKey++}`}
          className="list-decimal pl-5 flex flex-col gap-1.5 text-[14px] leading-[1.7] text-[var(--text-primary)]"
        >
          {items.map((item, idx) => (
            <li key={`ol-${blockKey}-${idx}`}>
              {renderInline(item, `ol-${blockKey}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("- ") &&
      !lines[i].trim().startsWith("* ") &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p
        key={`b-${blockKey++}`}
        className="text-[14px] leading-[1.7] text-[var(--text-primary)]"
      >
        {renderInline(paraLines.join(" "), `p-${blockKey}`)}
      </p>
    );
  }

  return (
    <div className={cn("bn-safe flex flex-col gap-3 break-words", className)}>
      {blocks}
    </div>
  );
}
