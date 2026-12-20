export const STORAGE_KEYS = {
  theme: 'assist_theme',
  systemPrompt: 'assist_system_prompt',
  temperature: 'assist_temperature',
  selectedModel: 'assist_model',
  sidebarOpen: 'assist_sidebar_open',
};

export const FALLBACK_MODELS = [
  {
    id: 'grok-4.7',
    label: 'Grok 4.7',
    description: 'Flagship model for reasoning, coding, and general chat',
  },
  {
    id: 'grok-4.6',
    label: 'Grok 4.6',
    description: 'High-accuracy coding and tool-calling performance',
  },
  {
    id: 'grok-4.5',
    label: 'Grok 4.5',
    description: 'Strong STEM, writing, and knowledge work',
  },
  {
    id: 'grok-4-fast',
    label: 'Grok 4 Fast',
    description: 'Lower-latency responses for quick conversations',
  },
  {
    id: 'grok-3',
    label: 'Grok 3',
    description: 'Previous-generation flagship model',
  },
  {
    id: 'grok-3-mini',
    label: 'Grok 3 Mini',
    description: 'Lightweight and fast reasoning model',
  },
];

export const TEMPERATURE_PRESETS = [
  { label: 'Precise', value: 0.2 },
  { label: 'Balanced', value: 0.7 },
  { label: 'Creative', value: 1.2 },
];

export const PROMPT_SUGGESTIONS = [
  {
    category: 'Explain',
    title: 'How transformers work',
    prompt:
      'Explain how transformer neural networks and self-attention work in simple terms, then include a short Python analogy.',
  },
  {
    category: 'Code',
    title: 'Build a React debounce hook',
    prompt:
      'Write a clean, reusable React custom hook called useDebounce with TypeScript-friendly JSDoc comments and a search input example.',
  },
  {
    category: 'Security',
    title: 'Prevent prompt injection',
    prompt:
      'Summarize the top 5 practical defenses against prompt injection attacks in LLM-powered web apps using a concise Markdown table.',
  },
  {
    category: 'Brainstorm',
    title: 'Weekend developer project',
    prompt:
      'Give me 5 original, portfolio-worthy full-stack project ideas I can realistically build over a weekend using React and Node.js.',
  },
];
