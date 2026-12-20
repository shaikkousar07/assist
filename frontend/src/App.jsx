import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, RefreshCw, TriangleAlert, X } from 'lucide-react';
import {
  clearAllConversations,
  deleteConversation,
  fetchConversation,
  fetchConversations,
  fetchHealth,
  fetchMe,
  fetchModels,
  loginAccount,
  logoutAccount,
  registerAccount,
  setUnauthorizedHandler,
  streamChat,
  updateConversation,
} from './api.js';
import AuthScreen from './components/AuthScreen.jsx';
import Sidebar from './components/Sidebar.jsx';
import Header from './components/Header.jsx';
import WelcomeScreen from './components/WelcomeScreen.jsx';
import MessageItem from './components/MessageItem.jsx';
import Composer from './components/Composer.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import { FALLBACK_MODELS, STORAGE_KEYS } from './utils/constants.js';

function loadStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? raw : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [theme, setTheme] = useState(() => loadStorage(STORAGE_KEYS.theme, 'dark'));
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = loadStorage(STORAGE_KEYS.sidebarOpen, null);
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
  });

  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [models, setModels] = useState(FALLBACK_MODELS);
  const [modelSource, setModelSource] = useState('default');
  const [selectedModel, setSelectedModel] = useState(() =>
    loadStorage(STORAGE_KEYS.selectedModel, 'grok-4.7')
  );
  const [defaultSystemPrompt, setDefaultSystemPrompt] = useState(
    'You are Assist, a helpful, accurate, and thoughtful AI assistant. Give clear, concise, well-structured answers using Markdown when helpful.'
  );
  const [systemPrompt, setSystemPrompt] = useState(() =>
    loadStorage(STORAGE_KEYS.systemPrompt, '')
  );
  const [temperature, setTemperature] = useState(() => {
    const parsed = Number(loadStorage(STORAGE_KEYS.temperature, '0.7'));
    return Number.isFinite(parsed) ? Math.min(2, Math.max(0, parsed)) : 0.7;
  });

  const [apiStatus, setApiStatus] = useState({ reachable: true, apiKeyConfigured: true });
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingChat, setLoadingChat] = useState(false);

  const [input, setInput] = useState('');
  const [editingMessage, setEditingMessage] = useState(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const abortRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const stickToBottomRef = useRef(true);

  const activeModelLabel = useMemo(() => {
    const found = models.find((m) => m.id === selectedModel);
    return found?.label || selectedModel;
  }, [models, selectedModel]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sidebarOpen, String(sidebarOpen));
    } catch {
      // ignore
    }
  }, [sidebarOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.selectedModel, selectedModel);
    } catch {
      // ignore
    }
  }, [selectedModel]);

  const stopStreaming = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setStreamingMessageId(null);
  }, []);

  const resetSessionState = useCallback(() => {
    stopStreaming();
    setUser(null);
    setConversations([]);
    setActiveId(null);
    setMessages([]);
    setInput('');
    setEditingMessage(null);
    setSettingsOpen(false);
  }, [stopStreaming]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      resetSessionState();
    });
    return () => setUnauthorizedHandler(null);
  }, [resetSessionState]);

  const refreshConversations = useCallback(async () => {
    try {
      const data = await fetchConversations();
      if (Array.isArray(data?.conversations)) {
        setConversations(data.conversations);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshStatus = useCallback(async (authenticated = Boolean(user)) => {
    try {
      const health = await fetchHealth();
      setApiStatus({
        reachable: true,
        service: health.service,
        apiKeyConfigured: Boolean(health.apiKeyConfigured),
        defaultModel: health.defaultModel,
      });
      if (health.apiKeyConfigured) {
        setBannerDismissed(false);
      }
    } catch {
      setApiStatus({ reachable: false, apiKeyConfigured: false });
      return;
    }

    if (!authenticated) return;

    const [modelsRes, convsRes] = await Promise.allSettled([
      fetchModels(),
      fetchConversations(),
    ]);

    if (modelsRes.status === 'fulfilled' && Array.isArray(modelsRes.value?.models)) {
      const list = modelsRes.value.models;
      if (list.length > 0) {
        setModels(list);
        setModelSource(modelsRes.value.source || 'default');
        setSelectedModel((prev) =>
          list.some((m) => m.id === prev) ? prev : modelsRes.value.defaultModel || list[0].id
        );
      }
    }

    if (convsRes.status === 'fulfilled' && Array.isArray(convsRes.value?.conversations)) {
      setConversations(convsRes.value.conversations);
    }
  }, [user]);

  // Initial session check on load
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [healthRes, meRes] = await Promise.allSettled([fetchHealth(), fetchMe()]);
        if (!active) return;

        if (healthRes.status === 'fulfilled') {
          setApiStatus({
            reachable: true,
            service: healthRes.value.service,
            apiKeyConfigured: Boolean(healthRes.value.apiKeyConfigured),
            defaultModel: healthRes.value.defaultModel,
          });
        } else {
          setApiStatus({ reachable: false, apiKeyConfigured: false });
        }

        if (meRes.status === 'fulfilled' && meRes.value?.user) {
          setUser(meRes.value.user);
          if (meRes.value.defaultSystemPrompt) {
            setDefaultSystemPrompt(meRes.value.defaultSystemPrompt);
          }
          await refreshStatus(true);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAuthenticated = useCallback(
    async (mode, credentials) => {
      const res =
        mode === 'register'
          ? await registerAccount(credentials)
          : await loginAccount(credentials);
      if (res?.user) {
        setUser(res.user);
        await refreshStatus(true);
      }
    },
    [refreshStatus]
  );

  const handleLogout = useCallback(async () => {
    try {
      await logoutAccount();
    } catch {
      // still clear client state
    }
    resetSessionState();
  }, [resetSessionState]);

  const handleNewChat = useCallback(() => {
    stopStreaming();
    setActiveId(null);
    setMessages([]);
    setInput('');
    setEditingMessage(null);
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
  }, [stopStreaming]);

  // Ctrl+K / Cmd+K for new chat
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, handleNewChat]);

  const scrollToBottom = useCallback((behavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    stickToBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && messages.length > 0);
  }, [messages.length]);

  useEffect(() => {
    if (stickToBottomRef.current) {
      scrollToBottom(isStreaming ? 'auto' : 'smooth');
    }
  }, [messages, isStreaming, scrollToBottom]);

  const handleSelectConversation = useCallback(
    async (id) => {
      if (id === activeId && !loadingChat) return;
      stopStreaming();
      setEditingMessage(null);
      setLoadingChat(true);
      setActiveId(id);
      try {
        const data = await fetchConversation(id);
        const conv = data?.conversation;
        if (conv) {
          setMessages(Array.isArray(conv.messages) ? conv.messages : []);
          if (conv.model) {
            setSelectedModel(conv.model);
          }
        }
      } catch (err) {
        setMessages([
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: err.message || 'Failed to load conversation.',
            isError: true,
          },
        ]);
      } finally {
        setLoadingChat(false);
        stickToBottomRef.current = true;
        setTimeout(() => scrollToBottom('auto'), 20);
      }
    },
    [activeId, loadingChat, scrollToBottom, stopStreaming]
  );

  const handleRenameConversation = useCallback(async (id, title) => {
    try {
      await updateConversation(id, { title });
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title, updatedAt: new Date().toISOString() } : c))
      );
    } catch {
      // ignore error
    }
  }, []);

  const handleDeleteConversation = useCallback(
    async (id) => {
      try {
        await deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (activeId === id) {
          handleNewChat();
        }
      } catch {
        // ignore error
      }
    },
    [activeId, handleNewChat]
  );

  const handleClearAllConversations = useCallback(async () => {
    stopStreaming();
    try {
      await clearAllConversations();
      setConversations([]);
      handleNewChat();
    } catch {
      // ignore
    }
  }, [handleNewChat, stopStreaming]);

  const handleSaveSystemPrompt = useCallback((prompt) => {
    setSystemPrompt(prompt);
    try {
      localStorage.setItem(STORAGE_KEYS.systemPrompt, prompt);
    } catch {
      // ignore
    }
  }, []);

  const handleSaveTemperature = useCallback((val) => {
    const clamped = Math.min(2, Math.max(0, Number(val)));
    setTemperature(clamped);
    try {
      localStorage.setItem(STORAGE_KEYS.temperature, String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const runChatStream = useCallback(
    async ({ promptText = '', regenerate = false, editMessageId = null }) => {
      if (isStreaming) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      stickToBottomRef.current = true;

      const tempUserId = `temp-user-${Date.now()}`;
      const tempAssistantId = `temp-assistant-${Date.now()}`;
      let activeAssistantId = tempAssistantId;

      setStreamingMessageId(tempAssistantId);

      if (regenerate) {
        setMessages((prev) => {
          const next = [...prev];
          if (
            next.length > 0 &&
            (next[next.length - 1].role === 'assistant' || next[next.length - 1].isError)
          ) {
            next.pop();
          }
          return [
            ...next,
            {
              id: tempAssistantId,
              role: 'assistant',
              content: '',
              reasoning: '',
              model: selectedModel,
            },
          ];
        });
      } else if (editMessageId) {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === editMessageId);
          const base = idx !== -1 ? prev.slice(0, idx) : prev;
          return [
            ...base,
            {
              id: tempUserId,
              role: 'user',
              content: promptText,
              model: selectedModel,
            },
            {
              id: tempAssistantId,
              role: 'assistant',
              content: '',
              reasoning: '',
              model: selectedModel,
            },
          ];
        });
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: tempUserId,
            role: 'user',
            content: promptText,
            model: selectedModel,
          },
          {
            id: tempAssistantId,
            role: 'assistant',
            content: '',
            reasoning: '',
            model: selectedModel,
          },
        ]);
      }

      try {
        await streamChat({
          conversationId: activeId,
          message: regenerate ? undefined : promptText,
          model: selectedModel,
          systemPrompt: systemPrompt.trim() || undefined,
          temperature,
          regenerate,
          editMessageId,
          signal: controller.signal,
          onEvent: (event, data) => {
            if (event === 'meta') {
              if (data.conversationId) {
                setActiveId(data.conversationId);
              }

              if (data.conversationId && data.title) {
                setConversations((prev) => {
                  const now = new Date().toISOString();
                  const existing = prev.find((c) => c.id === data.conversationId);
                  if (existing) {
                    return [
                      {
                        ...existing,
                        title: data.title,
                        model: data.model || selectedModel,
                        updatedAt: now,
                      },
                      ...prev.filter((c) => c.id !== data.conversationId),
                    ];
                  }
                  return [
                    {
                      id: data.conversationId,
                      title: data.title,
                      model: data.model || selectedModel,
                      messageCount: 1,
                      createdAt: now,
                      updatedAt: now,
                    },
                    ...prev,
                  ];
                });
              }

              if (data.assistantMessageId) {
                activeAssistantId = data.assistantMessageId;
                setStreamingMessageId(data.assistantMessageId);
              }

              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id === tempUserId && data.userMessage) return data.userMessage;
                  if (m.id === tempAssistantId && data.assistantMessageId) {
                    return { ...m, id: data.assistantMessageId };
                  }
                  return m;
                })
              );
            } else if (event === 'reasoning') {
              const chunk = data?.content || '';
              if (!chunk) return;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === activeAssistantId
                    ? { ...m, reasoning: (m.reasoning || '') + chunk }
                    : m
                )
              );
            } else if (event === 'delta') {
              const chunk = data?.content || '';
              if (!chunk) return;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === activeAssistantId
                    ? { ...m, content: (m.content || '') + chunk }
                    : m
                )
              );
            } else if (event === 'done') {
              if (data?.assistantMessage) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === activeAssistantId ? data.assistantMessage : m
                  )
                );
              }
              refreshConversations();
            } else if (event === 'error') {
              const errMsg = data?.message || 'An error occurred while contacting Assist.';
              if (data?.code === 'MISSING_API_KEY') {
                setApiStatus((prev) => ({ ...prev, reachable: true, apiKeyConfigured: false }));
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === activeAssistantId
                    ? {
                        ...m,
                        content: errMsg,
                        isError: true,
                      }
                    : m
                )
              );
              refreshConversations();
            }
          },
        });
      } catch (err) {
        if (err.name === 'AbortError') {
          refreshConversations();
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === activeAssistantId
                ? {
                    ...m,
                    content:
                      err.message ||
                      'Network error: make sure the Assist backend server is running on port 5000.',
                    isError: true,
                  }
                : m
            )
          );
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
        setStreamingMessageId(null);
      }
    },
    [activeId, isStreaming, refreshConversations, selectedModel, systemPrompt, temperature]
  );

  const handleSubmit = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    const editId = editingMessage?.id || null;
    setInput('');
    setEditingMessage(null);
    runChatStream({ promptText: trimmed, editMessageId: editId });
  }, [editingMessage, input, isStreaming, runChatStream]);

  const handleSelectSuggestion = useCallback(
    (prompt) => {
      setInput('');
      setEditingMessage(null);
      runChatStream({ promptText: prompt });
    },
    [runChatStream]
  );

  const handleEditMessage = useCallback((message) => {
    setEditingMessage(message);
    setInput(message.content || '');
  }, []);

  const handleRegenerate = useCallback(() => {
    if (!activeId || isStreaming) return;
    runChatStream({ regenerate: true });
  }, [activeId, isStreaming, runChatStream]);

  const showSetupBanner =
    !bannerDismissed && (apiStatus.reachable === false || apiStatus.apiKeyConfigured === false);

  const lastAssistantIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  }, [messages]);

  if (authChecking) {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center"
        style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-muted)' }}
      >
        <div className="flex items-center gap-1.5" aria-label="Loading Assist">
          <span className="typing-dot h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
          <span className="typing-dot h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
          <span className="typing-dot h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />
    );
  }

  return (
    <div
      className="flex h-screen w-screen overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeId={activeId}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onOpenSettings={() => setSettingsOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        apiStatus={apiStatus}
        user={user}
        onLogout={handleLogout}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <Header
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNewChat={handleNewChat}
          models={models}
          modelSource={modelSource}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {showSetupBanner && (
          <div className="shrink-0 px-3 pt-2.5 md:px-6">
            <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-600 dark:text-amber-300">
              <div className="flex min-w-0 items-center gap-2">
                <TriangleAlert className="h-4 w-4 shrink-0 text-amber-500" />
                <p className="truncate sm:whitespace-normal">
                  {apiStatus.reachable === false ? (
                    <>Backend is not reachable. Start the server in <code className="font-mono">backend/</code>.</>
                  ) : (
                    <>
                      Add your <code className="font-mono">XAI_API_KEY</code> in{' '}
                      <code className="font-mono">backend/.env</code> and restart the backend to enable live Assist responses.
                    </>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => refreshStatus(true)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition hover:bg-amber-500/15"
                  title="Check connection again"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span className="hidden sm:inline">Check</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  className="rounded-md p-1 transition hover:bg-amber-500/15"
                  aria-label="Dismiss banner"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative flex flex-1 flex-col overflow-y-auto"
        >
          {loadingChat ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex items-center gap-1.5" aria-label="Loading conversation">
                <span className="typing-dot h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
                <span className="typing-dot h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
                <span className="typing-dot h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
              </div>
            </div>
          ) : messages.length === 0 ? (
            <WelcomeScreen
              activeModelLabel={activeModelLabel}
              onSelectPrompt={handleSelectSuggestion}
            />
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-8 md:px-6">
              {messages.map((msg, idx) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isStreaming={isStreaming && msg.id === streamingMessageId}
                  isLastAssistant={idx === lastAssistantIndex}
                  onRegenerate={handleRegenerate}
                  onEditMessage={handleEditMessage}
                  onRetry={msg.isError ? handleRegenerate : undefined}
                />
              ))}
            </div>
          )}
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => {
              stickToBottomRef.current = true;
              scrollToBottom('smooth');
            }}
            className="absolute right-1/2 bottom-32 z-10 flex h-8 w-8 translate-x-1/2 items-center justify-center rounded-full border shadow-lg transition hover:scale-105"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            aria-label="Scroll to bottom"
            title="Scroll to bottom"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        )}

        <Composer
          input={input}
          onChange={setInput}
          onSubmit={handleSubmit}
          onStop={stopStreaming}
          isStreaming={isStreaming}
          activeModelLabel={activeModelLabel}
          editingMessage={editingMessage}
          onCancelEdit={() => {
            setEditingMessage(null);
            setInput('');
          }}
        />
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        systemPrompt={systemPrompt || defaultSystemPrompt}
        defaultSystemPrompt={defaultSystemPrompt}
        onSaveSystemPrompt={handleSaveSystemPrompt}
        temperature={temperature}
        onSaveTemperature={handleSaveTemperature}
        theme={theme}
        onSetTheme={setTheme}
        apiStatus={apiStatus}
        modelSource={modelSource}
        onRefreshStatus={() => refreshStatus(true)}
        onClearAllConversations={handleClearAllConversations}
      />
    </div>
  );
}
