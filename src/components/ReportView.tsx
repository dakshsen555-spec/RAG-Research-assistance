"use client";

import React from "react";
import { Citation } from "@/types/research";

interface ReportViewProps {
  markdown: string;
  citations: Citation[];
  activeCitationIndex: number | null;
  onSelectCitation: (index: number) => void;
}

function renderInlineText(
  text: string,
  citations: Citation[],
  activeCitationIndex: number | null,
  onSelectCitation: (index: number) => void
) {
  const parts = text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    const citeMatch = part.match(/^\[(\d+)\]$/);
    if (citeMatch) {
      const num = Number(citeMatch[1]);
      const exists = citations.some((c) => c.index === num);
      if (!exists) {
        return <span key={i}>{part}</span>;
      }
      const isActive = activeCitationIndex === num;
      return (
        <button
          key={i}
          type="button"
          onClick={() => onSelectCitation(num)}
          className={
            isActive
              ? "mx-0.5 inline-flex items-center rounded border border-[#d4af37] bg-[#d4af37] px-1.5 py-0.5 text-xs font-semibold text-black"
              : "mx-0.5 inline-flex items-center rounded border border-[#d4af37]/50 bg-[#1a1608] px-1.5 py-0.5 text-xs font-semibold text-[#d4af37] hover:bg-[#d4af37]/20"
          }
        >
          [{num}]
        </button>
      );
    }
    const boldMatch = part.match(/^\*\*([^*]+)\*\*$/);
    if (boldMatch) {
      return (
        <strong key={i} className="font-semibold text-[#f5e6b3]">
          {boldMatch[1]}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export default function ReportView({
  markdown,
  citations,
  activeCitationIndex,
  onSelectCitation,
}: ReportViewProps) {
  const lines = markdown.split("\n");

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[#ded8c8]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (line.startsWith("# ")) {
          return (
            <h1
              key={idx}
              className="border-b border-[#d4af37]/40 pb-2 text-lg font-bold text-[#d4af37]"
            >
              {line.slice(2)}
            </h1>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <h2
              key={idx}
              className="border-b border-[#d4af37]/25 pb-1.5 text-base font-semibold text-[#d4af37]"
            >
              {line.slice(3)}
            </h2>
          );
        }
        if (line.startsWith("### ")) {
          return (
            <h3 key={idx} className="pt-2 text-sm font-semibold text-[#f0d882]">
              {line.slice(4)}
            </h3>
          );
        }
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <div key={idx} className="flex gap-2 pl-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d4af37]" />
              <div>
                {renderInlineText(line.slice(2), citations, activeCitationIndex, onSelectCitation)}
              </div>
            </div>
          );
        }
        return (
          <p key={idx}>
            {renderInlineText(line, citations, activeCitationIndex, onSelectCitation)}
          </p>
        );
      })}
    </div>
  );
}
