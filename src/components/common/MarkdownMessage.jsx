import { useState } from 'react';
import { Copy, Check, Terminal } from 'lucide-react';

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-2.5 rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-800/90 bg-slate-900/80 px-3.5 py-1.5 text-[11px]">
        <span className="flex items-center gap-1.5 font-mono text-slate-400">
          <Terminal className="h-3 w-3 text-indigo-400" />
          <span>{language || 'code'}</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md bg-slate-800/90 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy Code</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text) {
  if (!text) return null;

  // Split by inline code (`...`) or bold (**...**)
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);

  return tokens.map((token, idx) => {
    if (!token) return null;

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="mx-0.5 rounded-md border border-slate-700/80 bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }

    return <span key={idx}>{token}</span>;
  });
}

function renderTextSegment(segment, baseKey) {
  const lines = segment.split('\n');
  const elements = [];
  let listItems = [];
  let listType = null; // 'ul' | 'ol'

  const flushList = (keySuffix) => {
    if (listItems.length === 0) return;
    if (listType === 'ol') {
      elements.push(
        <ol
          key={`${baseKey}-ol-${keySuffix}`}
          className="list-decimal pl-5 space-y-1 text-slate-200 my-1.5"
        >
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
    } else {
      elements.push(
        <ul
          key={`${baseKey}-ul-${keySuffix}`}
          className="list-disc pl-5 space-y-1 text-slate-200 my-1.5"
        >
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, lineIdx) => {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(lineIdx);
      return;
    }

    // Headings (###, ##, #)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(lineIdx);
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      const headingStyles =
        level === 1
          ? 'text-sm font-bold text-white pt-2 pb-0.5'
          : level === 2
          ? 'text-[13px] font-bold text-white pt-2 pb-0.5'
          : 'text-xs font-semibold text-indigo-200 pt-1.5';

      elements.push(
        <div key={`${baseKey}-h-${lineIdx}`} className={headingStyles}>
          {renderInline(content)}
        </div>
      );
      return;
    }

    // Unordered list (- or *)
    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType === 'ol') flushList(lineIdx);
      listType = 'ul';
      listItems.push(ulMatch[1]);
      return;
    }

    // Ordered list (1. 2. ...)
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType === 'ul') flushList(lineIdx);
      listType = 'ol';
      listItems.push(olMatch[1]);
      return;
    }

    // Regular paragraph line
    flushList(lineIdx);
    elements.push(
      <p key={`${baseKey}-p-${lineIdx}`} className="leading-relaxed text-slate-200">
        {renderInline(trimmed)}
      </p>
    );
  });

  flushList('end');
  return elements;
}

export default function MarkdownMessage({ content }) {
  if (!content) return null;

  // Split text into fenced code blocks and plain markdown segments
  const blocks = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({
        type: 'text',
        value: content.slice(lastIndex, match.index),
      });
    }
    blocks.push({
      type: 'code',
      language: match[1] || '',
      value: match[2].replace(/\n$/, ''),
    });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    blocks.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }

  return (
    <div className="space-y-1.5 text-xs">
      {blocks.map((block, idx) =>
        block.type === 'code' ? (
          <CodeBlock key={idx} language={block.language} code={block.value} />
        ) : (
          <div key={idx} className="space-y-1.5">
            {renderTextSegment(block.value, idx)}
          </div>
        )
      )}
    </div>
  );
}
