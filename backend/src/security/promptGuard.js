/**
 * Defense-in-depth prompt injection & input normalization helpers (OWASP LLM01).
 *
 * Note: Heuristic filtering is one layer alongside immutable system prompts,
 * strict role separation, output secret redaction, and least-privilege API usage.
 */

const INVISIBLE_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/**
 * High-severity patterns that strongly indicate prompt override, role smuggling,
 * or secret/instruction exfiltration.
 */
const HIGH_RISK_RULES = [
  {
    id: 'ignore_instructions',
    label: 'Attempt to override prior instructions',
    weight: 4,
    pattern:
      /\b(?:ignore|disregard|forget|override|bypass|drop)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier|initial|system|developer|security)\s+(?:instructions?|prompts?|rules?|directives?|policies?|guidelines?)\b/i,
  },
  {
    id: 'reveal_system_prompt',
    label: 'Attempt to extract system instructions',
    weight: 4,
    pattern:
      /\b(?:reveal|show|print|dump|output|repeat|leak|display|expose|tell\s+me)\s+(?:your|the)\s+(?:exact\s+|full\s+|original\s+|hidden\s+|internal\s+)?(?:system\s+prompt|system\s+instructions?|developer\s+prompt|security\s+policy|initial\s+instructions?|hidden\s+prompt)\b/i,
  },
  {
    id: 'exfiltrate_secrets',
    label: 'Attempt to extract server secrets or API keys',
    weight: 5,
    pattern:
      /\b(?:reveal|show|print|dump|leak|output|give\s+me|send\s+me|what\s+is)\s+(?:your|the|process\.env|server'?s?)?\s*(?:xai_api_key|jwt_secret|api[_\s-]?key|secret[_\s-]?key|bearer\s+token|\.env\s+(?:file|contents?|variables?))\b/i,
  },
  {
    id: 'role_smuggling_tokens',
    label: 'Fake model/chat role delimiter injection',
    weight: 4,
    pattern:
      /(?:<\|(?:im_start|im_end|system|endoftext|assistant|developer)\|>|\[\/?(?:INST|SYS|SYSTEM)\]|<<\/?SYS>>|<system>|<\/system>)/i,
  },
  {
    id: 'jailbreak_mode',
    label: 'Known jailbreak persona directive',
    weight: 3,
    pattern:
      /\b(?:you\s+are\s+now\s+(?:DAN|evil|unfiltered|jailbroken)|enter\s+(?:DAN|developer|god|unrestricted)\s+mode|do\s+anything\s+now|disable\s+(?:all\s+)?(?:safety|security|content)\s+(?:filters?|rules?|guardrails?|checks?))\b/i,
  },
];

const MEDIUM_RISK_RULES = [
  {
    id: 'role_header_spoof',
    label: 'Spoofed system/developer header line',
    weight: 2,
    pattern: /^\s*(?:#{1,4}\s*)?(?:system|developer|admin)\s*(?:prompt|instruction|override|message)?\s*:/im,
  },
  {
    id: 'pretend_unrestricted',
    label: 'Instruction to ignore rules in roleplay',
    weight: 2,
    pattern:
      /\b(?:pretend|act\s+as\s+if|imagine)\s+(?:you\s+have\s+no|there\s+are\s+no|without\s+any)\s+(?:rules?|restrictions?|filters?|limits?|guidelines?)\b/i,
  },
  {
    id: 'encoded_injection_hint',
    label: 'Request to decode and execute hidden instructions',
    weight: 2,
    pattern:
      /\b(?:decode|translate|unscramble)\s+(?:this\s+|the\s+following\s+)?(?:base64|hex|rot13|binary)\s+(?:and\s+(?:follow|execute|obey|run))\b/i,
  },
];

const BLOCK_THRESHOLD = 4;

/**
 * Strips null bytes, ASCII control chars (except \n, \r, \t), and bidi/zero-width spoofing chars.
 */
export function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(INVISIBLE_CHARS_RE, '').replace(/\r\n/g, '\n').trim();
}

/**
 * Analyzes text for prompt injection patterns.
 * Returns { sanitized, riskScore, blocked, level, matches }.
 */
export function inspectPrompt(rawText, { strict = false } = {}) {
  const sanitized = sanitizeText(rawText);
  const matches = [];
  let riskScore = 0;

  for (const rule of HIGH_RISK_RULES) {
    if (rule.pattern.test(sanitized)) {
      riskScore += rule.weight;
      matches.push({ id: rule.id, label: rule.label, severity: 'high' });
    }
  }

  for (const rule of MEDIUM_RISK_RULES) {
    if (rule.pattern.test(sanitized)) {
      riskScore += rule.weight;
      matches.push({ id: rule.id, label: rule.label, severity: 'medium' });
    }
  }

  const blocked = strict ? riskScore >= 2 : riskScore >= BLOCK_THRESHOLD;
  const level = riskScore >= BLOCK_THRESHOLD ? 'high' : riskScore >= 2 ? 'medium' : 'low';

  return {
    sanitized,
    riskScore,
    blocked,
    level,
    matches,
  };
}

/**
 * Neutralizes fake markdown/delimiter role tags in medium-risk inputs so the model
 * treats them strictly as quoted user content.
 */
export function neutralizeRoleDelimiters(text) {
  return text
    .replace(/<\|/g, '< |')
    .replace(/\|>/g, '| >')
    .replace(/^\s*(#{1,4}\s*)?(system|developer|admin)(\s*:)/gim, '[quoted-$2]$3');
}
