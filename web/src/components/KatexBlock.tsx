import katex from "katex";
import { useMemo } from "react";

interface KatexBlockProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

export function KatexBlock({ latex, displayMode = true, className = "" }: KatexBlockProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex || "", {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return "";
    }
  }, [latex, displayMode]);

  if (!latex.trim()) {
    return (
      <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
        No expression entered yet.
      </span>
    );
  }

  return <div dangerouslySetInnerHTML={{ __html: html }} className={className} />;
}

export function RichMathText({ text }: { text: string }) {
  const parts = useMemo(() => {
    const segments: Array<{ isMath: boolean; value: string }> = [];
    const re = /\$([^$]+)\$/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ isMath: false, value: text.slice(lastIndex, match.index) });
      }
      segments.push({ isMath: true, value: match[1] });
      lastIndex = re.lastIndex;
    }
    if (lastIndex < text.length) {
      segments.push({ isMath: false, value: text.slice(lastIndex) });
    }
    return segments;
  }, [text]);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part.isMath) return <span key={idx}>{part.value}</span>;
        let html = "";
        try {
          html = katex.renderToString(part.value, {
            displayMode: false,
            throwOnError: false,
            strict: false,
          });
        } catch {
          return <span key={idx}>{part.value}</span>;
        }
        return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </>
  );
}
