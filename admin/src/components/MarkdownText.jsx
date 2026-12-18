import { Fragment } from 'react';

// Minimal, safe markdown for AI answers: bold, italic, inline code, and
// bullet lists. Text is rendered as React nodes, never as raw HTML.
const INLINE_TOKEN = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

function renderInline(text, keyPrefix) {
  return String(text)
    .split(INLINE_TOKEN)
    .filter((part) => part !== '')
    .map((part, index) => {
      const key = `${keyPrefix}-${index}`;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={key}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return <code key={key} className="md-inline-code">{part.slice(1, -1)}</code>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={key}>{part.slice(1, -1)}</em>;
      }
      return <Fragment key={key}>{part}</Fragment>;
    });
}

export default function MarkdownText({ text, className = '' }) {
  const lines = String(text ?? '').split(/\r?\n/);
  const blocks = [];
  let listItems = [];

  const flushList = () => {
    if (!listItems.length) return;
    blocks.push(
      <ul className="md-list" key={`list-${blocks.length}`}>{listItems}</ul>
    );
    listItems = [];
  };

  lines.forEach((line, index) => {
    const bullet = /^\s*(?:•|-|\*)\s+(.*)$/.exec(line);
    if (bullet) {
      listItems.push(
        <li key={`item-${index}`}>{renderInline(bullet[1], `item-${index}`)}</li>
      );
      return;
    }

    flushList();

    if (!line.trim()) {
      blocks.push(<div className="md-spacer" key={`space-${index}`} />);
      return;
    }

    blocks.push(
      <p className="md-paragraph" key={`line-${index}`}>
        {renderInline(line, `line-${index}`)}
      </p>
    );
  });

  flushList();

  return <div className={`msg-text md-content ${className}`.trim()}>{blocks}</div>;
}
