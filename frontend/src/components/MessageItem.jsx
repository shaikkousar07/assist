import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  Copy,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import AssistLogo from './AssistLogo.jsx';
import MarkdownContent from './MarkdownContent.jsx';

export default function MessageItem({
  message,
  isStreaming = false,
  isLastAssistant = false,
  onRegenerate,
  onEditMessage,
  onRetry,
}) {
  const [copied, setCopied] = useState(false);
  const [reasoningOpen, setReasoningOpen] = useState(false);

  const isUser = message.role === 'user';
  const hasReasoning = Boolean(message.reasoning && message.reasoning.trim());

  // Automatically expand reasoning while actively thinking before content arrives
  useEffect(() => {
    if (isStreaming && hasReasoning && !message.content) {
      setReasoningOpen(true);
    }
  }, [isStreaming, hasReasoning, message.content]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (isUser) {
    return (
      <div className="animate-fade-in-up group flex flex-col items-end">
        <div
          className="max-w-[85%] rounded-2xl rounded-tr-md px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap md:max-w-[75%]"
          style={{
            backgroundColor: 'var(--bg-user-bubble)',
            color: 'var(--text-user-bubble)',
          }}
        >
          {message.content}
        </div>
        <div className="mt-1 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] transition"
            style={{ color: 'var(--text-muted)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            title="Copy prompt"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {onEditMessage && !isStreaming && (
            <button
              type="button"
              onClick={() => onEditMessage(message)}
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] transition"
              style={{ color: 'var(--text-muted)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              title="Edit and resend"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Error card message
  if (message.isError) {
    return (
      <div className="animate-fade-in-up flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-500">
          <AlertCircle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm">
          <p className="font-medium text-red-500">Unable to get response</p>
          <p className="mt-1 leading-relaxed text-red-400/95">{message.content}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-400 transition hover:bg-red-500/20"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  // Assistant message
  const waitingForFirstToken = isStreaming && !message.content && !hasReasoning;

  return (
    <div className="animate-fade-in-up group flex items-start gap-3 md:gap-4">
      <div
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <AssistLogo className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1">
        {/* Reasoning collapsible block */}
        {hasReasoning && (
          <div className="mb-2.5">
            <button
              type="button"
              onClick={() => setReasoningOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Brain className="h-3.5 w-3.5" />
              <span>{isStreaming && !message.content ? 'Thinking...' : 'Thought process'}</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${reasoningOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {reasoningOpen && (
              <div
                className="mt-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                {message.reasoning}
              </div>
            )}
          </div>
        )}

        {/* Content or typing indicator */}
        {waitingForFirstToken ? (
          <div className="flex h-8 items-center gap-1.5 px-1" aria-label="Assist is thinking">
            <span
              className="typing-dot h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--text-muted)' }}
            />
            <span
              className="typing-dot h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--text-muted)' }}
            />
            <span
              className="typing-dot h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--text-muted)' }}
            />
          </div>
        ) : (
          <MarkdownContent content={message.content || ''} isStreaming={isStreaming} />
        )}

        {/* Action bar */}
        {!isStreaming && (message.content || message.reasoning) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition"
              style={{ color: 'var(--text-muted)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              title="Copy response"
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

            {isLastAssistant && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition"
                style={{ color: 'var(--text-muted)' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                title="Regenerate response"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
            )}

            {message.model && (
              <span
                className="ml-1 rounded-full border px-2 py-0.5 font-mono text-[10px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                {message.model}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
