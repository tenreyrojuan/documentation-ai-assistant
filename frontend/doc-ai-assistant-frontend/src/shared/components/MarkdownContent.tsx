import {
  Children,
  cloneElement,
  isValidElement,
  useState,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckIcon, CopyIcon } from "./Icons";

export interface MarkdownCitationRef {
  citation_index: number;
  filename: string;
  page_number: number;
}

export interface MarkdownContentProps<T extends MarkdownCitationRef> {
  content: string;
  citations?: T[];
  onSelectCitation?: (citation: T) => void;
  className?: string;
}

const CITATION_TOKEN_REGEX = /(\[\d+\])/g;

function extractCodeText(children: ReactNode): string {
  if (typeof children === "string") {
    return children;
  }
  if (Array.isArray(children)) {
    return children.map(extractCodeText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(children)) {
    return extractCodeText(children.props.children);
  }
  return "";
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const languageMatch = className ? /language-([\w-]+)/.exec(className) : null;
  const languageLabel = languageMatch ? languageMatch[1] : null;
  const rawCode = extractCodeText(children).replace(/\n$/, "");

  const handleCopy = () => {
    if (!navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(rawCode).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="border-border bg-surface-subtle my-3 overflow-hidden rounded-xl border">
      <div className="border-border bg-canvas/60 text-ink-muted flex items-center justify-between border-b px-3.5 py-1.5 text-xs">
        <span className="font-mono font-medium">
          {languageLabel ?? "código"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Código copiado" : "Copiar bloque de código"}
          className="text-ink-secondary hover:bg-surface hover:text-ink inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150"
        >
          {copied ? (
            <>
              <CheckIcon className="text-success h-3.5 w-3.5" />
              <span>Copiado</span>
            </>
          ) : (
            <>
              <CopyIcon className="h-3.5 w-3.5" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <pre className="text-ink p-3.5">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
}

function decorateCitationsInNodes<T extends MarkdownCitationRef>(
  nodes: ReactNode,
  citationMap: Map<number, T>,
  onSelectCitation: (citation: T) => void
): ReactNode {
  return Children.map(nodes, (child, childIndex) => {
    if (typeof child === "string") {
      if (!child.includes("[")) {
        return child;
      }
      const parts = child.split(CITATION_TOKEN_REGEX);
      if (parts.length === 1) {
        return child;
      }
      return parts.map((segment, partIndex) => {
        const match = /^\[(\d+)\]$/.exec(segment);
        if (!match) {
          return segment;
        }
        const indexNumber = Number(match[1]);
        const matchedCitation = citationMap.get(indexNumber);
        if (!matchedCitation) {
          return segment;
        }
        return (
          <button
            key={`cit-inline-${childIndex}-${partIndex}-${indexNumber}`}
            type="button"
            onClick={() => onSelectCitation(matchedCitation)}
            title={`${matchedCitation.filename}, página ${matchedCitation.page_number}`}
            aria-label={`Ver cita ${indexNumber}: ${matchedCitation.filename}, página ${matchedCitation.page_number}`}
            className="border-accent-border bg-accent-soft text-accent hover:bg-accent mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md border px-1.5 align-baseline text-xs font-semibold transition-colors duration-150 hover:text-white"
          >
            {indexNumber}
          </button>
        );
      });
    }

    if (
      isValidElement<{ children?: ReactNode }>(child) &&
      child.type !== "code" &&
      child.type !== "pre" &&
      child.props.children !== undefined
    ) {
      return cloneElement(child, {
        children: decorateCitationsInNodes(
          child.props.children,
          citationMap,
          onSelectCitation
        ),
      });
    }

    return child;
  });
}

export function MarkdownContent<T extends MarkdownCitationRef>({
  content,
  citations,
  onSelectCitation,
  className = "",
}: MarkdownContentProps<T>) {
  const citationMap = new Map<number, T>();
  if (citations) {
    for (const item of citations) {
      citationMap.set(item.citation_index, item);
    }
  }

  const withCitations = (children: ReactNode): ReactNode => {
    if (!onSelectCitation || citationMap.size === 0) {
      return children;
    }
    return decorateCitationsInNodes(children, citationMap, onSelectCitation);
  };

  const components: Components = {
    p: ({ children }) => <p>{withCitations(children)}</p>,
    li: ({ children }) => <li>{withCitations(children)}</li>,
    blockquote: ({ children }) => (
      <blockquote>{withCitations(children)}</blockquote>
    ),
    td: ({ children }) => <td>{withCitations(children)}</td>,
    a: ({ href, children }) => {
      const isSafeUrl =
        typeof href === "string" && /^(https?:\/\/|mailto:)/i.test(href);
      if (!isSafeUrl) {
        return <span>{children}</span>;
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
    table: ({ children }) => (
      <div className="border-border bg-surface my-3.5 overflow-x-auto rounded-xl border">
        <table>{children}</table>
      </div>
    ),
    pre: ({ children }) => {
      if (
        isValidElement<{ className?: string; children?: ReactNode }>(children)
      ) {
        return (
          <CodeBlock className={children.props.className}>
            {children.props.children}
          </CodeBlock>
        );
      }
      return <pre>{children}</pre>;
    },
  };

  return (
    <div className={`markdown-body ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
