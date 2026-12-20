import { useMemo, useState } from 'react';
import {
  Check,
  LogOut,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import AssistLogo from './AssistLogo.jsx';
import { groupConversationsByDate } from '../utils/dateGroups.js';

export default function Sidebar({
  isOpen,
  onClose,
  conversations,
  activeId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onOpenSettings,
  theme,
  onToggleTheme,
  apiStatus,
  user,
  onLogout,
}) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, search]);

  const grouped = useMemo(() => groupConversationsByDate(filtered), [filtered]);

  const startRename = (e, conv) => {
    e.stopPropagation();
    setConfirmDeleteId(null);
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const commitRename = async (id) => {
    const trimmed = editTitle.trim();
    setEditingId(null);
    if (trimmed) {
      await onRenameConversation(id, trimmed);
    }
  };

  const handleDeleteClick = async (e, id) => {
    e.stopPropagation();
    if (confirmDeleteId === id) {
      setConfirmDeleteId(null);
      await onDeleteConversation(id);
    } else {
      setConfirmDeleteId(id);
    }
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r transition-all duration-200 ease-out md:static md:z-auto ${
          isOpen
            ? 'w-[272px] translate-x-0 opacity-100'
            : 'w-[272px] -translate-x-full opacity-0 md:w-0 md:translate-x-0 md:overflow-hidden md:border-r-0 md:opacity-0'
        }`}
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex h-full w-[272px] flex-col">
          {/* Brand + Collapse */}
          <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2">
            <button
              type="button"
              onClick={onNewChat}
              className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition hover:opacity-80"
              title="Start a new chat"
            >
              <div
                className="flex h-7 w-7 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <AssistLogo className="h-4 w-4" />
              </div>
              <span className="text-[15px] font-semibold tracking-tight">Assist</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 transition"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              aria-label="Close sidebar"
              title="Close sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* New Chat button */}
          <div className="px-3 pt-1 pb-2">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                if (window.innerWidth < 768) onClose();
              }}
              className="flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-sm font-medium transition"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-surface)')}
            >
              <span className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                New chat
              </span>
              <kbd
                className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                Ctrl+K
              </kbd>
            </button>
          </div>

          {/* Search input */}
          <div className="px-3 pb-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-lg border py-1.5 pr-7 pl-8 text-xs outline-none transition"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'transparent',
                  color: 'var(--text-primary)',
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
                onBlur={(e) => (e.currentTarget.style.borderColor = 'transparent')}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Conversation History List */}
          <div className="flex-1 overflow-y-auto px-2.5 pb-3">
            {grouped.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center px-3 py-10 text-center"
                style={{ color: 'var(--text-muted)' }}
              >
                <MessageSquare className="mb-2 h-5 w-5 opacity-60" />
                <p className="text-xs">
                  {search.trim() ? 'No matching chats' : 'Your chat history will appear here'}
                </p>
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.label} className="mb-4">
                  <div
                    className="px-2 pb-1.5 text-[11px] font-medium tracking-wide uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {group.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((conv) => {
                      const isActive = conv.id === activeId;
                      const isEditing = editingId === conv.id;
                      const isConfirmingDelete = confirmDeleteId === conv.id;

                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            if (!isEditing) {
                              setConfirmDeleteId(null);
                              onSelectConversation(conv.id);
                              if (window.innerWidth < 768) onClose();
                            }
                          }}
                          onMouseLeave={() => {
                            if (isConfirmingDelete) setConfirmDeleteId(null);
                          }}
                          className="group relative flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] transition"
                          style={{
                            backgroundColor: isActive ? 'var(--bg-active)' : 'transparent',
                            color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                          }}
                          onMouseEnter={(e) => {
                            if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                          }}
                        >
                          {isEditing ? (
                            <div
                              className="flex flex-1 items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                autoFocus
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRename(conv.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                onBlur={() => commitRename(conv.id)}
                                className="w-full rounded border px-1.5 py-0.5 text-xs outline-none"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-primary)',
                                }}
                              />
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  commitRename(conv.id);
                                }}
                                className="rounded p-1 hover:opacity-80"
                                aria-label="Save title"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="flex-1 truncate font-normal">{conv.title}</span>
                              <div
                                className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
                                  isActive || isConfirmingDelete
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => startRename(e, conv)}
                                  className="rounded p-1 transition hover:opacity-100"
                                  style={{ color: 'var(--text-muted)' }}
                                  title="Rename chat"
                                  aria-label="Rename chat"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteClick(e, conv.id)}
                                  className={`rounded p-1 transition ${
                                    isConfirmingDelete
                                      ? 'bg-red-500/15 text-red-500'
                                      : 'hover:text-red-500'
                                  }`}
                                  style={
                                    isConfirmingDelete ? undefined : { color: 'var(--text-muted)' }
                                  }
                                  title={
                                    isConfirmingDelete
                                      ? 'Click again to delete'
                                      : 'Delete chat'
                                  }
                                  aria-label="Delete chat"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer controls */}
          <div
            className="border-t px-3 py-2.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {/* API status strip */}
            <button
              type="button"
              onClick={onOpenSettings}
              className="mb-1.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  apiStatus?.reachable === false
                    ? 'bg-red-500'
                    : apiStatus?.apiKeyConfigured
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                }`}
              />
              <span className="truncate">
                {apiStatus?.reachable === false
                  ? 'Backend offline'
                  : apiStatus?.apiKeyConfigured
                    ? 'Assist API connected'
                    : 'API key required'}
              </span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition"
                style={{ color: 'var(--text-secondary)' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <Settings className="h-3.5 w-3.5" />
                Settings
              </button>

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
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>

            {user && (
              <div
                className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold uppercase"
                    style={{
                      backgroundColor: 'var(--accent-btn-bg)',
                      color: 'var(--accent-btn-fg)',
                    }}
                  >
                    {(user.name || user.email || 'U').slice(0, 1)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                      {user.name}
                    </p>
                    <p className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-md p-1.5 transition hover:text-red-500"
                  style={{ color: 'var(--text-muted)' }}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
