<div align="center">

# Explain Bytes

[![Live Site](https://img.shields.io/badge/Explain%20Bytes-Deployed-2ea44f?style=flat&logo=googlecloud&logoColor=white)](https://docs.pratyushworks.tech)
[![Frontend](https://img.shields.io/badge/React%2019-Vite%207-61DAFB?style=flat&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![MDX](https://img.shields.io/badge/Content-MDX%203-1B1F24?style=flat&logo=mdx&logoColor=white)](https://mdxjs.com)
[![Backend](https://img.shields.io/badge/Node.js-Express%20+%20tRPC-339933?style=flat&logo=nodedotjs&logoColor=white)](https://trpc.io)
[![Collab](https://img.shields.io/badge/Realtime-Yjs%20+%20Hocuspocus-E66B5B?style=flat&logo=socketdotio&logoColor=white)](https://tiptap.dev/hocuspocus)
[![Auth](https://img.shields.io/badge/Auth-Auth0-EB5424?style=flat&logo=auth0&logoColor=white)](https://auth0.com)
[![Database](https://img.shields.io/badge/Cloudflare%20D1-Drizzle%20ORM-F38020?style=flat&logo=cloudflare&logoColor=white)](https://orm.drizzle.team)
[![Search](https://img.shields.io/badge/Search-Typesense-D90429?style=flat&logo=typesense&logoColor=white)](https://typesense.org)
[![Cache](https://img.shields.io/badge/Cache-Upstash%20Redis-00E9A3?style=flat&logo=redis&logoColor=white)](https://upstash.com)
[![TTS](https://img.shields.io/badge/Audio-AWS%20Polly%20+%20S3-FF9900?style=flat&logo=amazonaws&logoColor=white)](https://aws.amazon.com/polly)
[![Docker](https://img.shields.io/badge/Container-Docker-2496ED?style=flat&logo=docker&logoColor=white)](https://www.docker.com)
[![Cloud Run](https://img.shields.io/badge/Hosting-Cloud%20Run-4285F4?style=flat&logo=googlecloud&logoColor=white)](https://cloud.google.com/run)

Interactive engineering learning platform combining long-form MDX documentation, visual system simulations, active-recall flashcards, a fast engineering glossary, chapter audio narration, and a real-time collaborative MDX studio.

</div>

## Core Features

### 1. Flash Docs (`/docs`, `/docs/system-design/:slug`)
- **25 System Design chapters** written in MDX (`client/src/content/system-design/`) organized across *Introduction*, *Building Blocks*, and *Design Patterns*.
- **Build-time MDX pipeline (`vite.config.ts`)**:
  - `@mdx-js/rollup` compiles each `.mdx` chapter into a code-split lazy React chunk (`import.meta.glob`) with `remark-gfm`, `remark-math`, `remark-frontmatter`, `rehype-katex`, `rehype-slug`, and `rehype-highlight`.
  - A custom Vite virtual module (`virtual:mdx-raw-sources`) reads raw MDX sources for frontmatter metadata and automatic `"On this page"` table-of-contents extraction.
  - Link hover/focus prefetching via `prefetchChapter(slug)` (`client/src/lib/systemDesignDocs.ts`).
- **Reading progress tracking** (`useReadingProgress`) persisted per chapter.
- **Custom MDX components** (`SystemDesignMdxComponents`) including rendered Mermaid diagrams, KaTeX math, and syntax-highlighted code blocks.

### 2. Interactive System Simulations (`/docs/system-design/:slug/simulation`)
Lazy-loaded interactive sandboxes integrated directly into chapters:
- **DNS** (`/docs/system-design/dns/simulation`) — hierarchical DNS resolution sandbox.
- **Database** (`/docs/system-design/database/simulation`) — database internals & operations simulation.
- **Load Balancing** (`/docs/system-design/load-balancing/simulation`) — multi-tab dashboard covering Multi-Tier Flow, Routing Algorithms, and SSL/TLS Strategies.

### 3. Flashcards Study Room (`/flashcards`, `/flashcards/:deck`)
- **4 Core Decks** (`client/src/data/flashcardDecks.ts`):
  - `system-design` (System Design)
  - `operating-systems` (Operating Systems)
  - `networking` (Networking)
  - `dbms` (Database Management)
- Shuffle, keyboard/card flip interactions, and progress tracking.

### 4. Engineering Terms Index (`/terms`, `/engineering-terms`)
- Full-text & typo-tolerant engineering glossary backed by **Typesense** (`server/typesense.ts`) and **Upstash Redis** (`server/redis.ts`), with a local starter glossary fallback (`data/sample-terms.ts` + `@shared/engineeringTerms`).
- **Cache-aside + Hot-Search flow**:
  1. Checks Upstash Redis first (`search:<category>:<limit>:<query>`) and returns cached results (`cache: "hit"`) without hitting Typesense.
  2. Tracks query popularity in a Redis sorted set (`hot:searches`) and extends TTL (`4h`) for repeated hot queries.
  3. On cache miss, queries Typesense (`num_typos: 2`, weighted fields `term`, `tags`, `category`, `definition`) and caches the response (`1h` default TTL).
  4. Exposes `terms.search`, `terms.bySlug`, and `terms.related` via tRPC (`server/routers.ts`).
- Keyboard shortcuts (`Cmd/Ctrl + K` or `/`) and category filtering across 8 disciplines.

### 5. Chapter Audio Narration (AWS Polly + S3)
- Converts chapter MDX to clean spoken text (`mdxToPlainText` in `server/chapterAudio.ts`), stripping code blocks, Mermaid diagrams, JSX tags, and markdown syntax.
- Synthesizes MP3 audio via **Amazon Polly** (`Engine: "generative"`, `VoiceId: "Stephen"`), caches generated audio in **Amazon S3** (`tts/system-design-<slug>.mp3`), and returns presigned S3 URLs (`expiresIn: 3600`) via tRPC `chapterAudio.get`.

### 6. Real-Time Collaborative MDX Studio (`/collaborate`, `/collaborate/:documentId`)
- **CRDT collaboration** powered by **Yjs** + **Hocuspocus** (`server/collaborative/hocuspocus.ts`) over WebSockets (`/collab` upgraded via `crossws` in `server/_core/index.ts`).
- **Dual synchronized editors** (`client/src/components/collaborative/CollaborativeRoom.tsx`) with live Markdown preview:
  - **MDX Source Mode**: Monaco Editor (`@monaco-editor/react` + `y-monaco`) with paper/midnight/contrast themes and remote awareness cursors.
  - **Rich Text Mode**: TipTap (`@tiptap/react`, `StarterKit`, `Table`, `Markdown`, `Collaboration`, `CollaborationCaret`).
- **Room controls & workflow**:
  - Capped at **5 concurrent collaborators** per room (`RoomCapacityRegistry`).
  - Document lifecycle states: `draft` → `published` → `approved` / `rejected`.
  - Any authenticated user can **fork** another user's draft (`forked_from_document_id` self-reference); only the original owner can publish or delete.
  - Persists both Markdown `content` and binary CRDT `ydoc_state` (`blob`) in Cloudflare D1.

### 7. Admin Review & Git Publisher (`/admin`)
- Admin dashboard (`client/src/pages/AdminDashboard.tsx`) gated by admin email (`server/collaborative/http.ts`).
- Lists published manuscripts, previews rendered/raw MDX, and lets admins **reject** or **approve** submissions.
- Approving (`server/collaborative/git-publisher.ts`) automatically writes the `.mdx` file with frontmatter into `client/src/content/<section>/<category>/<slug>.mdx` and commits/pushes to Git.

---

## Technical Architecture

| Layer | Stack |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 7, Tailwind CSS v4, Wouter, Radix UI, Lucide Icons, TanStack Query + tRPC v11 (`superjson`) |
| **Backend** | Node.js, Express, tRPC v11, Hocuspocus (`@hocuspocus/server` + `crossws`) |
| **Auth** | Auth0 (`@auth0/auth0-react` SPA PKCE + refresh tokens on client; `jose` JWKS JWT verification in `server/collaborative/auth.ts`) |
| **Database** | Cloudflare D1 (SQLite) via Drizzle ORM (`drizzle/schema.ts`, `drizzle-orm/sqlite-proxy` HTTP `/raw` client in `server/db.ts`, `drizzle-orm/d1` in `drizzle/index.ts`) |
| **Search & Cache** | Typesense (`typesense`) + Upstash Redis (`@upstash/redis`) |
| **Audio / Storage** | AWS Polly (`@aws-sdk/client-polly`) + AWS S3 (`@aws-sdk/client-s3`, presigned URLs) |

### Database Schema (`drizzle/schema.ts`)
- **`users`**: `id` (UUID text PK), `email` (unique), `auth_subject` (Auth0 `sub`, unique index), `name`, `avatar_url`, `oauth_provider`, `email_verified`, `role`, `last_login`, `created_at`, `updated_at`.
- **`documents`**: `id` (UUID text PK), `document_id` (unique nanoid), `owner_id` (FK → `users.id` cascade), `title`, `description`, `topic`, `category`, `content`, `format`, `status` (`draft | review | approved | rejected | published`), `ydoc_state` (blob), `forked_from_document_id`, `published_at`, `reviewed_by` (FK → `users.id` set null), `reviewed_at`, `created_at`, `updated_at`.

### API & WebSocket Endpoints
- **`POST /api/auth/sync-user`** — verifies Auth0 JWT and upserts the user in `users`.
- **`/api/trpc/*`** — tRPC router (`chapterAudio.get`, `terms.search`, `terms.bySlug`, `terms.related`, `system.*`).
- **`/api/collaborative/*`** — Express router protected by Auth0 Bearer JWT (`GET/POST /documents`, `GET /documents/:id`, `POST /documents/:id/save`, `publish`, `fork`, `DELETE /documents/:id`, and `/admin/documents*`).
- **`WS /collab`** — Hocuspocus WebSocket endpoint authenticating via Auth0 token (`onAuthenticate` / `onTokenSync`) and enforcing origin checks (`COLLABORATION_ALLOWED_ORIGINS`).

---

## Project Structure

```text
├── client/src/
│   ├── _core/hooks/useAuth.ts        # Auth0 wrapper + user DB sync
│   ├── components/
│   │   ├── collaborative/            # CollaborativeRoom (Monaco + TipTap + Yjs)
│   │   ├── docs/                     # MDX components, audio player
│   │   └── simulations/              # DNS, Database, Load Balancing sandboxes
│   ├── content/system-design/        # 25 System Design .mdx chapters
│   ├── data/                         # Flashcard decks
│   ├── lib/systemDesignDocs.ts       # Lazy MDX glob + virtual raw metadata loader
│   └── pages/                        # Home, FlashDocs, SystemDesignReader, Flashcards,
│                                     # EngineeringTerms, CollaborativeDocuments, AdminDashboard, Login
├── server/
│   ├── _core/                        # Express + Vite + crossws + tRPC bootstrap
│   ├── collaborative/                # Auth0 verifier, Hocuspocus, HTTP router, Git publisher
│   ├── db.ts                         # Drizzle sqlite-proxy client for Cloudflare D1
│   ├── redis.ts                      # Upstash Redis cache & hot-search tracker
│   ├── typesense.ts                  # Typesense search + Redis cache + local fallback
│   ├── chapterAudio.ts               # AWS Polly TTS + S3 caching
│   └── routers.ts                    # App tRPC router
├── drizzle/
│   ├── schema.ts                     # SQLite/D1 Drizzle schema (users, documents)
│   └── index.ts                      # D1 binding helper
└── shared/                           # Worker/API auth & engineering glossary types/data
```

---

## Environment Variables

```ini
# Auth0 (Frontend + Backend)
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=your-auth0-client-id
VITE_AUTH0_DOMAIN=your-tenant.us.auth0.com
VITE_AUTH0_CLIENT_ID=your-auth0-client-id

# Cloudflare D1
CLOUDFLARE_ACCOUNT_ID=your-account-id
CLOUDFLARE_DATABASE_ID=your-d1-database-id
CLOUDFLARE_D1_TOKEN=your-d1-api-token

# Typesense
TYPESENSE_HOST=your-typesense-host
TYPESENSE_PORT=443
TYPESENSE_PROTOCOL=https
TYPESENSE_API_KEY=your-typesense-api-key
TYPESENSE_COLLECTION=engineering_terms

# Upstash Redis
UPSTASH_REDIS_REST_URL=https://your-upstash-url.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-token

# Chapter Audio (AWS Polly + S3, optional)
EXPLAINBYTES_CHAPTER_AUDIO_ENABLED=true
EXPLAINBYTES_AWS_ACCESS_KEY_ID=your-aws-key
EXPLAINBYTES_AWS_SECRET_ACCESS_KEY=your-aws-secret
EXPLAINBYTES_AWS_REGION=us-east-1
EXPLAINBYTES_AWS_S3_BUCKET_NAME=your-s3-bucket

# Collaborative Publishing & CORS (optional)
COLLABORATION_ALLOWED_ORIGINS=https://your-domain.com
GITHUB_TOKEN=your-github-pat
GITHUB_REPO=owner/repo
GITHUB_BRANCH=main
```

---

## Scripts

```bash
pnpm install        # Install dependencies
pnpm dev            # Start Express + Hocuspocus + Vite HMR dev server (port 3000)
pnpm check          # TypeScript type check (tsc --noEmit)
pnpm test           # Run Vitest test suite
pnpm build          # Build Vite client (dist/public) + bundle server (dist/)
pnpm start          # Run production server (dist/index.js)
pnpm db:push        # Generate and apply Drizzle migrations to Cloudflare D1
```