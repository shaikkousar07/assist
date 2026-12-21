# Assist — Secure AI Chat Assistant

A clean, modern, security-hardened AI chat application (**Assist**) built with **React + Vite + Tailwind CSS** on the frontend and **Node.js + Express** on the backend, with real-time Server-Sent Events (SSE) streaming powered by the xAI Grok API (`https://api.x.ai/v1`).

## Architecture & Project Structure

```text
chat/
├── backend/
│   ├── src/
│   │   ├── index.js                 # Express wiring, Helmet, CORS, rate limits, error handler
│   │   ├── config.js                # Validated env config, JWT secret, SSRF URL check, guard policy
│   │   ├── middleware/
│   │   │   ├── auth.js              # HS256 JWT verification (HttpOnly cookie / Bearer), requireAuth, requireRole
│   │   │   ├── rateLimiter.js       # apiLimiter, authLimiter, chatLimiter (express-rate-limit)
│   │   │   ├── security.js          # Helmet CSP/HSTS headers, request ID, no-cache, JSON/global error handlers
│   │   │   └── validate.js          # Strict Zod schemas & sanitization middleware
│   │   ├── security/
│   │   │   ├── promptGuard.js       # Prompt injection detection, role-smuggling & invisible-char defense
│   │   │   └── outputSanitizer.js   # Redacts API keys, JWTs, bearer tokens & filesystem paths
│   │   ├── services/
│   │   │   ├── authService.js       # scrypt password hashing, timing-safe check, JWT, lockout
│   │   │   ├── userStore.js         # Atomic JSON user persistence (mode 0600, no hash leaks)
│   │   │   ├── conversationStore.js # Per-user isolated conversation storage (ownerId enforced)
│   │   │   └── grokService.js       # Hardened upstream client (immutable guard, history cap, timeouts)
│   │   └── routes/
│   │       ├── health.js            # Minimal public GET /api/health
│   │       ├── auth.js              # /api/auth/{register,login,logout,me}
│   │       ├── models.js            # Authenticated GET /api/models
│   │       └── conversations.js     # Authenticated, owner-authorized CRUD + POST /api/chat (SSE)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AssistLogo.jsx
│   │   │   ├── AuthScreen.jsx       # Sign in / Create account UI
│   │   │   ├── Composer.jsx
│   │   │   ├── Header.jsx
│   │   │   ├── MarkdownContent.jsx  # GFM + highlight.js + safe URL protocol filtering
│   │   │   ├── MessageItem.jsx
│   │   │   ├── SettingsModal.jsx
│   │   │   ├── Sidebar.jsx          # History search/rename/delete + user profile & sign out
│   │   │   └── WelcomeScreen.jsx
│   │   ├── utils/
│   │   ├── api.js                   # Credentialed REST & SSE client
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── vite.config.js
│   └── package.json
└── package.json
```

## Security Controls Implemented

- **Authentication**: Account registration/login backed by `crypto.scrypt` password hashing (random 16-byte salt + `crypto.timingSafeEqual`), HS256-pinned JWTs stored in **HttpOnly, SameSite=Lax** cookies, brute-force account lockout after 5 failed attempts, and dummy hash verification to reduce email enumeration timing leaks.
- **Authorization (IDOR protection)**: All `/api/models`, `/api/conversations*`, and `/api/chat` routes require `requireAuth`. Every conversation read/update/delete/chat operation verifies `ownerId === req.user.id` and returns `404` for unauthorized IDs.
- **Input Validation**: Strict `zod` schemas with `.strict()` (rejects unknown fields), UUID parameter validation, `100kb` JSON body limit, message/title/prompt length caps, and safe malformed-JSON handling.
- **Prompt Injection Defense**: Invisible/bidi control character stripping, heuristic blocking of instruction-override / role-smuggling / secret-exfiltration attempts (stricter on custom `systemPrompt`), delimiter neutralization on medium-risk inputs, immutable server-side `SECURITY_SYSTEM_GUARD`, and strict `user`/`assistant` role filtering on history.
- **Vulnerability Hardening**: Helmet headers (CSP, `X-Frame-Options: DENY`, `nosniff`, HSTS in production), explicit CORS origin allowlist (never `*` with credentials), per-route rate limiting, SSRF-safe `https://` upstream validation with `redirect: 'error'`, upstream timeouts, secret/path redaction in errors and responses, minimal public `/api/health`, and safe Markdown link protocol validation (`http:`, `https:`, `mailto:` only).

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Minimal service health & key-configured status |
| `POST` | `/api/auth/register` | Public (rate-limited) | Create a user account and set session cookie |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticate and set session cookie |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Required | Return current authenticated user |
| `GET` | `/api/models` | Required | List available models |
| `GET` | `/api/conversations` | Required | List current user's conversations |
| `POST` | `/api/conversations` | Required | Create a conversation owned by current user |
| `GET` | `/api/conversations/:id` | Required + Owner | Get a conversation |
| `PATCH` | `/api/conversations/:id` | Required + Owner | Update title/model |
| `DELETE` | `/api/conversations/:id` | Required + Owner | Delete a conversation |
| `DELETE` | `/api/conversations` | Required | Clear only current user's conversations |
| `POST` | `/api/chat` | Required + Owner + Rate-limited | Prompt-guarded SSE streaming chat |

## Quick Start

1. `npm run install:all`
2. Copy `backend/.env.example` to `backend/.env` and configure `JWT_SECRET` (32+ chars) and `XAI_API_KEY`.
3. Run `npm run dev:backend` and `npm run dev:frontend` in separate terminals.
4. Open [http://localhost:5173](http://localhost:5173), create an account, and start chatting.

## Deployment (Render + Netlify)

### 1. Deploy Backend on Render
1. Push your repo to GitHub and create a new **Blueprint** (uses [`render.yaml`](./render.yaml)) or **Web Service** pointing to `backend/`.
2. Settings:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Node Version:** `22` (matches `engines.node >=20.19.0` required by Mongoose 9)
3. Set environment variables:
   - `NODE_ENV=production`
   - `TRUST_PROXY=true`
   - `COOKIE_SECURE=true`
   - `COOKIE_SAMESITE=none` *(required for cross-site Netlify → Render cookies)*
   - `JWT_SECRET` *(32+ random chars; auto-generated via Blueprint)*
   - `CORS_ORIGIN=https://<your-netlify-site>.netlify.app` *(no trailing slash; comma-separate multiple origins)*
   - `XAI_API_KEY` *(your Groq or xAI API key)*
   - `XAI_BASE_URL` *(e.g. `https://api.groq.com/openai/v1` for Groq or `https://api.x.ai/v1` for xAI)*
   - `XAI_MODEL` *(e.g. `openai/gpt-oss-120b`)*
   - `MONGODB_URI` *(your MongoDB Atlas connection string)*
   - `MONGODB_DB_NAME=assist_chat`

### 2. Deploy Frontend on Netlify
1. Import the GitHub repository in Netlify.
2. Settings are pre-configured via [`netlify.toml`](./netlify.toml) (plus [`frontend/public/_redirects`](./frontend/public/_redirects) and [`frontend/public/_headers`](./frontend/public/_headers) if you set the Base directory to `frontend` manually):
   - **Base Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Publish Directory:** `dist`
   - **Node Version:** `22`
3. Set environment variable in Netlify (**Site configuration → Environment variables**):
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com` *(no trailing slash)*
4. Deploy (or trigger a redeploy after setting `VITE_API_BASE_URL` since Vite bakes it into the build).
5. Copy your final Netlify URL and set it as `CORS_ORIGIN` on Render.

> If you prefer Vercel for the frontend instead, [`frontend/vercel.json`](./frontend/vercel.json) is also included.

### Notes on MongoDB Atlas
- In Atlas **Network Access**, allow Render's outbound IPs (or `0.0.0.0/0` for starter deployments).
- Every conversation automatically stores `ownerName` alongside `ownerId` and `messages`.
