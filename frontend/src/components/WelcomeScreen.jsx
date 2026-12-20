import { ArrowUpRight, Code2, Lightbulb, ShieldCheck, Sparkles } from 'lucide-react';
import AssistLogo from './AssistLogo.jsx';
import { PROMPT_SUGGESTIONS } from '../utils/constants.js';

const CATEGORY_ICONS = {
  Explain: Lightbulb,
  Code: Code2,
  Security: ShieldCheck,
  Brainstorm: Sparkles,
};

export default function WelcomeScreen({ activeModelLabel, onSelectPrompt }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-12 text-center">
      <div
        className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border shadow-sm"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <AssistLogo className="h-7 w-7" />
      </div>

      <h1
        className="text-2xl font-semibold tracking-tight md:text-3xl"
        style={{ color: 'var(--text-primary)' }}
      >
        How can Assist help?
      </h1>

      <p className="mt-2 max-w-md text-sm" style={{ color: 'var(--text-muted)' }}>
        Powered by <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>{activeModelLabel}</span> with prompt protection, authentication, and real-time streaming.
      </p>

      <div className="mt-9 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {PROMPT_SUGGESTIONS.map((item) => {
          const Icon = CATEGORY_ICONS[item.category] || Sparkles;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onSelectPrompt(item.prompt)}
              className="group flex flex-col items-start rounded-2xl border p-4 text-left transition duration-150"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-elevated)';
                e.currentTarget.style.borderColor = 'var(--border-strong)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-surface)';
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
              }}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.category}
                </span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100"
                  style={{ color: 'var(--text-muted)' }}
                />
              </div>
              <p className="mt-2 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                {item.title}
              </p>
              <p
                className="mt-1 line-clamp-2 text-xs leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                {item.prompt}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
