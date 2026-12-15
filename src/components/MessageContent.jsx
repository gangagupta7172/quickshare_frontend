
import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Copy, Check } from "lucide-react";

const MessageContent = ({ content = "" }) => {
  const [copiedCode, setCopiedCode] = useState(null);

  if (!content) return null;

  const copyText = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(id);
      window.setTimeout(() => setCopiedCode(null), 1500);
    } catch (error) {
      console.error("Could not copy text:", error);
    }
  };

  // Detect complete code messages that were sent without Markdown fences.
  const looksLikeCode = (text) => {
    const trimmed = text.trim();

    if (!trimmed) return false;

    // Already fenced code is handled by ReactMarkdown.
    if (trimmed.startsWith("```")) return false;

    const codeStartPatterns = [
      /^import\s.+from\s/m,
      /^import\s.+;\s*$/m,
      /^export\s+(default|const|function|class)/m,
      /^function\s+\w+/m,
      /^(const|let|var)\s+\w+\s*=/m,
      /^class\s+\w+/m,
      /^<!DOCTYPE\s+html/i,
      /^<html[\s>]/i,
    ];

    const hasCodeStart = codeStartPatterns.some((pattern) =>
      pattern.test(trimmed)
    );

    const codeIndicators = [
      /<\/?[A-Z][A-Za-z0-9.]*(?:\s|\/?>)/,
      /=>/,
      /;\s*$/m,
      /^\s*(return|if|else|for|while)\s*[\({]/m,
      /^\s*<\/?[a-z][a-z0-9-]*(?:\s|\/?>)/m,
    ];

    const indicatorCount = codeIndicators.filter((pattern) =>
      pattern.test(trimmed)
    ).length;

    return hasCodeStart || indicatorCount >= 2;
  };

  // If the whole message is code, display it as one code block.
  if (looksLikeCode(content)) {
    const code = content.trim();
    const blockId = `code-${code}`;

    return (
      <div className="message-content">
        <div className="formatted-code-block">
          <div className="formatted-code-header">
            <span className="formatted-code-language">Code</span>

            <button
              type="button"
              className="code-copy-button"
              onClick={() => copyText(code, blockId)}
              title={copiedCode === blockId ? "Copied!" : "Copy code"}
              aria-label={
                copiedCode === blockId ? "Code copied" : "Copy code"
              }
            >
              {copiedCode === blockId ? (
                <Check size={16} />
              ) : (
                <Copy size={16} />
              )}
            </button>
          </div>

          <SyntaxHighlighter
            language="jsx"
            style={oneDark}
            PreTag="div"
            wrapLongLines={false}
            customStyle={{
              margin: 0,
              padding: "16px",
              background: "#252832",
              fontSize: "13px",
              lineHeight: 1.65,
              overflowX: "auto",
            }}
          >
            {code}
          </SyntaxHighlighter>
        </div>
      </div>
    );
  }

  // Normal messages and Markdown-fenced code use the existing renderer.
  return (
    <div className="message-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => (
            <p className="formatted-paragraph">{children}</p>
          ),

          ul: ({ children }) => (
            <ul className="formatted-list">{children}</ul>
          ),

          ol: ({ children }) => (
            <ol className="formatted-list">{children}</ol>
          ),

          blockquote: ({ children }) => (
            <blockquote className="formatted-quote">
              {children}
            </blockquote>
          ),

          code({ children, className, ...props }) {
            const match = /language-([\w+-]+)/.exec(className || "");
            const code = String(children).replace(/\n$/, "");
            const isInline = !match && !String(children).includes("\n");

            if (isInline) {
              return (
                <code className="inline-code" {...props}>
                  {children}
                </code>
              );
            }

            const language = match?.[1] || "text";
            const blockId = `${language}-${code}`;

            return (
              <div className="formatted-code-block">
                <div className="formatted-code-header">
                  <span className="formatted-code-language">
                    {language}
                  </span>

                  <button
                    type="button"
                    className="code-copy-button"
                    onClick={() => copyText(code, blockId)}
                    title={copiedCode === blockId ? "Copied!" : "Copy code"}
                    aria-label={
                      copiedCode === blockId ? "Code copied" : "Copy code"
                    }
                  >
                    {copiedCode === blockId ? (
                      <Check size={16} />
                    ) : (
                      <Copy size={16} />
                    )}
                  </button>
                </div>

                <SyntaxHighlighter
                  language={language}
                  style={oneDark}
                  PreTag="div"
                  wrapLongLines={false}
                  customStyle={{
                    margin: 0,
                    padding: "16px",
                    background: "#252832",
                    fontSize: "13px",
                    lineHeight: 1.65,
                    overflowX: "auto",
                  }}
                >
                  {code}
                </SyntaxHighlighter>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

export default MessageContent;
