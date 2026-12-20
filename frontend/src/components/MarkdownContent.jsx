import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import java from 'highlight.js/lib/languages/java';
import cpp from 'highlight.js/lib/languages/cpp';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import markdown from 'highlight.js/lib/languages/markdown';
import yaml from 'highlight.js/lib/languages/yaml';
import { Check, Copy } from 'lucide-react';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('jsx', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('tsx', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('json', json);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('css', css);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('java', java);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c', cpp);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('rs', rust);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('md', markdown);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);

function CodeBlock({ language, value }) {
  const [copied, setCopied] = useState(false);

  const highlighted = useMemo(() => {
    const lang = (language || '').toLowerCase();
    try {
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(value, { language: lang }).value;
      }
      if (value.length < 15000) {
        return hljs.highlightAuto(value).value;
      }
    } catch {
      // fall back to plain escaped text
    }
    return null;
  }, [language, value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="my-3 overflow-hidden rounded-xl border"
      style={{
        backgroundColor: 'var(--code-bg)',
        borderColor: 'var(--code-border)',
      }}
    >
      <div
        className="flex items-center justify-between border-b px-3.5 py-2 text-xs"
        style={{
          backgroundColor: 'var(--code-header-bg)',
          borderColor: 'var(--code-border)',
          color: 'var(--text-secondary)',
        }}
      >
        <span className="font-mono text-[11px] font-medium lowercase">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span className="text-emerald-500">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed">
        {highlighted ? (
          <code
            className="hljs font-mono"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
        ) : (
          <code
            className="font-mono"
            style={{
              fontFamily: "'JetBrains Mono', ui-monospace, monospace",
              color: 'var(--code-text)',
            }}
          >
            {value}
          </code>
        )}
      </pre>
    </div>
  );
}

export default function MarkdownContent({ content, isStreaming = false }) {
  return (
    <div className={`markdown-body ${isStreaming && content ? 'streaming-cursor' : ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            const codeEl = Array.isArray(children) ? children[0] : children;
            const className = codeEl?.props?.className || '';
            const match = /language-([\w-]+)/.exec(className);
            const raw = codeEl?.props?.children;
            const text = String(Array.isArray(raw) ? raw.join('') : raw ?? '').replace(/\n$/, '');
            return <CodeBlock language={match?.[1] || ''} value={text} />;
          },
          code({ className, children, ...props }) {
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
          a({ href, children, ...props }) {
            let safeHref = null;
            if (typeof href === 'string') {
              try {
                const parsed = new URL(href, window.location.origin);
                if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
                  safeHref = href;
                }
              } catch {
                safeHref = null;
              }
            }
            if (!safeHref) {
              return <span>{children}</span>;
            }
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                {...props}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
