import { useEffect, useRef } from 'react';
import { ArrowUp, Pencil, Square, X } from 'lucide-react';

export default function Composer({
  input,
  onChange,
  onSubmit,
  onStop,
  isStreaming,
  disabled = false,
  activeModelLabel,
  editingMessage,
  onCancelEdit,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    if (editingMessage) {
      textareaRef.current?.focus();
    }
  }, [editingMessage]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && input.trim()) {
        onSubmit();
      }
    } else if (e.key === 'Escape' && editingMessage) {
      onCancelEdit?.();
    }
  };

  const canSend = input.trim().length > 0 && !disabled;

  return (
    <div
      className="shrink-0 px-3 pt-2 pb-4 md:px-6"
      style={{
        background:
          'linear-gradient(to top, var(--bg-app) 75%, color-mix(in srgb, var(--bg-app) 0%, transparent))',
      }}
    >
      <div className="mx-auto w-full max-w-3xl">
        {editingMessage && (
          <div
            className="mb-2 flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Pencil className="h-3 w-3 shrink-0" />
              Editing message — sending will regenerate from this point
            </span>
            <button
              type="button"
              onClick={onCancelEdit}
              className="ml-2 rounded p-0.5 transition hover:opacity-80"
              aria-label="Cancel editing"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div
          className="flex flex-col rounded-2xl border shadow-sm transition-shadow"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
          onFocus={(e) => {
            e.currentTarget.style.boxShadow = '0 0 0 3px var(--ring-focus)';
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              e.currentTarget.style.boxShadow = 'none';
            }
          }}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder={
              editingMessage ? 'Edit your message...' : 'Message Assist...'
            }
            className="max-h-[200px] min-h-[52px] w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed outline-none"
            style={{ color: 'var(--text-primary)' }}
          />

          <div className="flex items-center justify-between px-3 pb-2.5">
            <div className="flex items-center gap-2">
              <span
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {activeModelLabel}
              </span>
              {input.length > 500 && (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {input.length.toLocaleString()} chars
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span
                className="hidden text-[11px] sm:inline"
                style={{ color: 'var(--text-muted)' }}
              >
                Enter to send · Shift+Enter newline
              </span>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="flex h-8 w-8 items-center justify-center rounded-xl transition hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--accent-btn-bg)',
                    color: 'var(--accent-btn-fg)',
                  }}
                  title="Stop generating"
                  aria-label="Stop generating"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={!canSend}
                  className="flex h-8 w-8 items-center justify-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-35"
                  style={{
                    backgroundColor: 'var(--accent-btn-bg)',
                    color: 'var(--accent-btn-fg)',
                  }}
                  title="Send message"
                  aria-label="Send message"
                >
                  <ArrowUp className="h-4 w-4 stroke-[2.25]" />
                </button>
              )}
            </div>
          </div>
        </div>

        <p
          className="mt-2 text-center text-[11px]"
          style={{ color: 'var(--text-muted)' }}
        >
          Assist can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
