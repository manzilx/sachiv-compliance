import { Fragment, type ReactNode } from "react";

/**
 * A small markdown renderer for AI and template output. Deliberately not a full parser —
 * it handles exactly what the prompts and templates emit: headings, lists, bold, italic,
 * inline code and rules. Everything is rendered as React elements, never as raw HTML, so
 * model output can never inject markup.
 */

function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  // Split on **bold**, *italic*, `code` — keeping the delimiters via capture groups.
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);

  parts.forEach((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      out.push(<strong key={key}>{part.slice(2, -2)}</strong>);
    } else if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      out.push(<code key={key}>{part.slice(1, -1)}</code>);
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      out.push(<em key={key}>{part.slice(1, -1)}</em>);
    } else if (part) {
      out.push(<Fragment key={key}>{part}</Fragment>);
    }
  });

  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let paragraph: string[] = [];

  const flushList = () => {
    if (!list) return;
    const items = list.items.map((item, i) => <li key={i}>{inline(item, `li-${blocks.length}-${i}`)}</li>);
    blocks.push(list.ordered ? <ol key={`b${blocks.length}`}>{items}</ol> : <ul key={`b${blocks.length}`}>{items}</ul>);
    list = null;
  };

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const joined = paragraph.join(" ");
    blocks.push(<p key={`b${blocks.length}`}>{inline(joined, `p-${blocks.length}`)}</p>);
    paragraph = [];
  };

  const flushAll = () => {
    flushList();
    flushParagraph();
  };

  for (const raw of lines) {
    const trimmed = raw.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    if (trimmed === "---" || trimmed === "***") {
      flushAll();
      blocks.push(<hr key={`b${blocks.length}`} />);
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushAll();
      const level = heading[1].length;
      const content = inline(heading[2], `h-${blocks.length}`);
      blocks.push(
        level <= 2 ? <h2 key={`b${blocks.length}`}>{content}</h2> : <h3 key={`b${blocks.length}`}>{content}</h3>
      );
      continue;
    }

    const bullet = /^[-*]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      flushParagraph();
      if (!list || list.ordered) {
        flushList();
        list = { ordered: false, items: [] };
      }
      list.items.push(bullet[1]);
      continue;
    }

    const ordered = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (ordered) {
      flushParagraph();
      if (!list || !list.ordered) {
        flushList();
        list = { ordered: true, items: [] };
      }
      list.items.push(ordered[1]);
      continue;
    }

    // A continuation line inside a list item.
    if (list && /^\s{2,}/.test(raw)) {
      list.items[list.items.length - 1] += ` ${trimmed}`;
      continue;
    }

    flushList();
    paragraph.push(trimmed);
  }

  flushAll();

  return <div className="md">{blocks}</div>;
}
