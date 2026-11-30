import { Fragment, type ReactNode } from "react";
import CopyButton from "./CopyButton";
import { parseMarkdown, type Align, type Block, type Inline } from "./parseMarkdown";

const alignClass: Record<NonNullable<Align>, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return <Fragment key={index}>{node.value}</Fragment>;
      case "strong":
        return <strong className="font-extrabold text-blue-strong" key={index}>{renderInline(node.children)}</strong>;
      case "em":
        return <em key={index}>{renderInline(node.children)}</em>;
      case "code":
        return <code className="rounded bg-blue-soft px-1 py-px font-mono text-[0.9em] text-blue" key={index}>{node.value}</code>;
      case "link":
        return (
          <a
            className="font-medium text-blue underline decoration-blue/40 underline-offset-2 hover:text-blue-strong hover:decoration-current"
            href={node.href}
            key={index}
            target="_blank"
            rel="noopener noreferrer nofollow"
          >
            {renderInline(node.children)}
          </a>
        );
    }
  });
}

const headingClass: Record<1 | 2 | 3 | 4, string> = {
  1: "text-[1.2em]",
  2: "text-[1.12em]",
  3: "text-[1.05em]",
  4: "text-[1em]",
};

function renderBlock(block: Block, key: number): ReactNode {
  switch (block.type) {
    case "heading": {
      const Tag = (`h${Math.min(block.level + 2, 6)}`) as "h3" | "h4" | "h5" | "h6";
      return <Tag className={`mt-3 mb-1.5 font-bold tracking-tight text-text first:mt-0 ${headingClass[block.level]}`} key={key}>{renderInline(block.content)}</Tag>;
    }
    case "paragraph":
      return (
        <p className="m-0 [&+*]:mt-[0.65em]" key={key}>
          {block.lines.map((line, index) => (
            <Fragment key={index}>
              {index > 0 && <br />}
              {renderInline(line)}
            </Fragment>
          ))}
        </p>
      );
    case "list": {
      const items = block.items.map((item, index) => (
        <li className="pl-0.5 [&+li]:mt-1" key={index}>{renderInline(item)}</li>
      ));
      return block.ordered
        ? <ol className="my-1 list-decimal pl-[1.4em] marker:text-accent [&+*]:mt-[0.65em]" key={key}>{items}</ol>
        : <ul className="my-1 list-disc pl-[1.4em] marker:text-accent [&+*]:mt-[0.65em]" key={key}>{items}</ul>;
    }
    case "code":
      return (
        <figure className="my-2 overflow-hidden rounded-xl border border-border bg-surface-subtle [&+*]:mt-[0.65em]" key={key}>
          <figcaption className="flex items-center justify-between gap-2 border-b border-border bg-surface-solid/60 py-0.5 pr-1 pl-3 text-[11px] font-semibold text-muted">
            <span>{block.lang || "code"}</span>
            {block.closed && <CopyButton text={block.text} label="Copy" ariaLabel={`Copy ${block.lang || "code"} snippet`} />}
          </figcaption>
          <pre className="m-0 overflow-x-auto p-3 font-mono text-[12.5px] leading-relaxed text-text" tabIndex={0}><code>{block.text}</code></pre>
        </figure>
      );
    case "quote":
      return (
        <blockquote className="my-1 border-l-[3px] border-blue/40 pl-3 text-muted [&+*]:mt-[0.65em]" key={key}>
          {block.blocks.map(renderBlock)}
        </blockquote>
      );
    case "hr":
      return <hr className="my-3 border-0 border-t border-border" key={key} />;
    case "table":
      return (
        <div className="my-2 overflow-x-auto rounded-xl border border-border [&+*]:mt-[0.65em]" key={key} tabIndex={0} role="region" aria-label="Table">
          <table className="w-full border-collapse text-[0.92em]">
            <thead className="bg-surface-subtle">
              <tr>
                {block.header.map((cell, index) => (
                  <th className={`border-b border-border px-3 py-2 font-semibold ${alignClass[block.align[index] ?? "left"]}`} key={index} scope="col">{renderInline(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr className="[&+tr]:border-t [&+tr]:border-border" key={rowIndex}>
                  {row.map((cell, index) => (
                    <td className={`px-3 py-2 align-top ${alignClass[block.align[index] ?? "left"]}`} key={index}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/** Renders an assistant answer. Everything becomes React text nodes, so HTML in the answer is inert. */
export default function Markdown({ content }: { content: string }) {
  return <div className="whitespace-normal">{parseMarkdown(content).map(renderBlock)}</div>;
}
