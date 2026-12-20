import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { TEMPERATURE_PRESETS } from '../utils/constants.js';

export default function SettingsModal({
  isOpen,
  onClose,
  systemPrompt,
  defaultSystemPrompt,
  onSaveSystemPrompt,
  temperature,
  onSaveTemperature,
  theme,
  onSetTheme,
  apiStatus,
  modelSource,
  onRefreshStatus,
  onClearAllConversations,
}) {
  const [draftPrompt, setDraftPrompt] = useState(systemPrompt);
  const [confirmClear, setConfirmClear] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraftPrompt(systemPrompt);
      setConfirmClear(false);
    }
  }, [isOpen, systemPrompt]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshStatus();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSave = () => {
    onSaveSystemPrompt(draftPrompt);
    onClose();
  };

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    await onClearAllConversations();
    setConfirmClear(false);
    onClose();
  };

  const isHealthy = apiStatus?.reachable && apiStatus?.apiKeyConfigured;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-fade-in-up flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-base font-semibold">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 transition"
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* API Connection Status */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Assist API Status
              </h3>
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition"
                style={{ color: 'var(--text-secondary)' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            <div
              className="rounded-xl border p-3.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 font-medium">
                {isHealthy ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <span className="text-emerald-500">Connected to Assist AI backend</span>
                  </>
                ) : (
                  <>
                    <TriangleAlert className="h-4 w-4 text-amber-500" />
                    <span className="text-amber-500">
                      {apiStatus?.reachable === false
                        ? 'Backend server is unreachable'
                        : 'XAI_API_KEY not configured'}
                    </span>
                  </>
                )}
              </div>
              {apiStatus?.reachable && (
                <div className="mt-2 space-y-1 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <div>Service: {apiStatus.service || 'assist-api'}</div>
                  <div>Default model: {apiStatus.defaultModel}</div>
                  <div>Model catalog: {modelSource === 'live' ? 'Live from provider' : 'Built-in defaults'}</div>
                </div>
              )}
              {!isHealthy && apiStatus?.reachable !== false && (
                <p className="mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Copy <code className="font-mono">backend/.env.example</code> to{' '}
                  <code className="font-mono">backend/.env</code>, add your{' '}
                  <code className="font-mono">XAI_API_KEY</code> from{' '}
                  <a
                    href="https://console.x.ai/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    console.x.ai
                  </a>
                  , and restart the backend server.
                </p>
              )}
            </div>
          </section>

          {/* Appearance */}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Appearance
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'light', label: 'Light', icon: Sun },
              ].map(({ id, label, icon: Icon }) => {
                const active = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSetTheme(id)}
                    className="flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'var(--bg-elevated)',
                      borderColor: active ? 'var(--border-strong)' : 'var(--border-subtle)',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Temperature */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                Temperature
              </h3>
              <span className="font-mono text-xs font-medium">{temperature.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={temperature}
              onChange={(e) => onSaveTemperature(Number(e.target.value))}
              className="w-full accent-zinc-500"
            />
            <div className="mt-2 flex gap-2">
              {TEMPERATURE_PRESETS.map((preset) => {
                const active = Math.abs(temperature - preset.value) < 0.05;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onSaveTemperature(preset.value)}
                    className="flex-1 rounded-lg border px-2 py-1 text-xs font-medium transition"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                      borderColor: active ? 'var(--border-strong)' : 'var(--border-subtle)',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {preset.label} ({preset.value})
                  </button>
                );
              })}
            </div>
          </section>

          {/* System Prompt */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                System Prompt
              </h3>
              <button
                type="button"
                onClick={() => setDraftPrompt(defaultSystemPrompt)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs transition hover:opacity-80"
                style={{ color: 'var(--text-secondary)' }}
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
            <textarea
              rows={3}
              value={draftPrompt}
              onChange={(e) => setDraftPrompt(e.target.value)}
              placeholder="Customize how Assist responds..."
              className="w-full rounded-xl border p-3 text-sm leading-relaxed outline-none transition"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'var(--border-subtle)')}
            />
          </section>

          {/* Danger Zone */}
          <section className="border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Clear chat history</p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Permanently delete all of your saved conversations.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClear}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  confirmClear
                    ? 'border-red-500 bg-red-500 text-white'
                    : 'border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500/20'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmClear ? 'Confirm delete' : 'Clear all'}
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border px-4 py-2 text-sm font-medium transition"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl px-4 py-2 text-sm font-medium transition hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-btn-bg)',
              color: 'var(--accent-btn-fg)',
            }}
          >
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
}
