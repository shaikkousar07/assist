import { z } from 'zod';
import { config } from '../config.js';
import { sanitizeText } from '../security/promptGuard.js';

const modelIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/, 'Invalid model identifier.');

const uuidSchema = z.string().uuid('Invalid identifier format.');

export const registerSchema = z
  .object({
    name: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(1, 'Name is required.').max(80, 'Name must be 80 characters or fewer.')),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address.')
      .max(254, 'Email address is too long.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
      .regex(/[0-9]/, 'Password must contain at least one number.'),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address.')
      .max(254),
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

export const conversationIdParamSchema = z.object({
  id: uuidSchema,
});

export const createConversationSchema = z
  .object({
    title: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(1).max(config.limits.maxTitleLength))
      .optional(),
    model: modelIdSchema.optional(),
  })
  .strict();

export const updateConversationSchema = z
  .object({
    title: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(1).max(config.limits.maxTitleLength))
      .optional(),
    model: modelIdSchema.optional(),
  })
  .strict()
  .refine((data) => data.title !== undefined || data.model !== undefined, {
    message: 'Provide at least a title or model to update.',
  });

export const chatSchema = z
  .object({
    conversationId: uuidSchema.nullable().optional(),
    message: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().max(config.limits.maxMessageLength, `Message exceeds maximum length of ${config.limits.maxMessageLength} characters.`))
      .optional(),
    model: modelIdSchema.optional(),
    systemPrompt: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().max(config.limits.maxSystemPromptLength, `System prompt exceeds ${config.limits.maxSystemPromptLength} characters.`))
      .optional(),
    temperature: z.number().finite().min(0).max(2).optional(),
    regenerate: z.boolean().optional(),
    editMessageId: uuidSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.regenerate && (!data.message || data.message.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['message'],
        message: 'Message content is required.',
      });
    }
    if (data.regenerate && data.editMessageId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['editMessageId'],
        message: 'Cannot regenerate and edit a message at the same time.',
      });
    }
  });

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = formatZodIssues(result.error);
      return res.status(400).json({
        error: details[0]?.message || 'Invalid request payload.',
        code: 'VALIDATION_ERROR',
        details,
      });
    }
    req.validatedBody = result.data;
    return next();
  };
}

export function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params ?? {});
    if (!result.success) {
      const details = formatZodIssues(result.error);
      return res.status(400).json({
        error: details[0]?.message || 'Invalid route parameter.',
        code: 'VALIDATION_ERROR',
        details,
      });
    }
    req.validatedParams = result.data;
    return next();
  };
}
