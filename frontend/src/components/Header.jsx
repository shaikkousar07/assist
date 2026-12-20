import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Moon,
  PanelLeftOpen,
  Settings,
  SquarePen,
  Sun,
} from 'lucide-react';

export default function Header({
  sidebarOpen,
  onOpenSidebar,
  onNewChat,
  models,
  modelSource,
  selectedModel,
  onSelectModel,
  theme,
  onToggleTheme,
  onOpenSettings,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  const activeModel = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    label: selectedModel,
    description: 'xAI Grok model',
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <header
      className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b px-3 backdrop-blur-md md:px-4"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-app) 84%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex items-center gap-1.5">
        {!sidebarOpen && (
          <>
            <button
              type="button"
              onClick={onOpenSidebar}
              className="rounded-lg p-2 transition"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              title="Open sidebar"
              aria-label="Open sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNewChat}
              className="rounded-lg p-2 transition"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              title="New chat"
              aria-label="New chat"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          </>
        )}

        {/* Model Selector */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold transition"
            style={{ color: 'var(--text-primary)' }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <span>{activeModel.label}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
              style={{ color: 'var(--text-muted)' }}
            />
          </button>

          {menuOpen && (
            <div
              className="animate-fade-in-up absolute top-full left-0 mt-1.5 w-72 overflow-hidden rounded-2xl border p-1.5 shadow-xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>Assist Models</span>
                <span className="rounded-full border px-1.5 py-0.5 text-[10px]" style={{ borderColor: 'var(--border-subtle)' }}>
                  {modelSource === 'live' ? 'Live' : 'Default'}
                </span>
              </div>
              <div className="max-h-72 space-y-0.5 overflow-y-auto">
                {models.map((m) => {
                  const selected = m.id === selectedModel;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelectModel(m.id);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition"
                      style={{
                        backgroundColor: selected ? 'var(--bg-elevated)' : 'transparent',
                      }}
                      onMouseEnter={(e) => {
                        if (!selected) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!selected) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                          <span>{m.label}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                          {m.description}
                        </p>
                      </div>
                      {selected && (
                        <Check
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: 'var(--text-primary)' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleTheme}
          className="rounded-lg p-2 transition"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-lg p-2 transition"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          title="Settings"
          aria-label="Open settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
