# AI Customer Support and Document Q&A

This project is a TypeScript customer-support application with two conversational
workflows:

1. **Customer support chat** retrieves relevant FAQ entries and can look up an
   order through a Gemini function call.
2. **Document Q&A** lets a user upload documents, extracts and indexes their
   contents, then answers questions using only relevant chunks from the
   documents attached to that conversation.

The document workflow is a Retrieval-Augmented Generation (RAG) system. It
combines vector similarity search with PostgreSQL full-text search, filters
each result set independently for relevance, and fuses their rankings with
Reciprocal Rank Fusion (RRF) before passing context to the language model.

## Features

- Express API written in TypeScript, with a React/Vite frontend.
- Gemini-powered chat, question rewriting, conversation summaries, and
  embeddings.
- FAQ retrieval for customer-support chat and an order-status tool.
- Document conversations with upload, processing status, history, deletion,
  and streamed answers.
- Background document processing with Redis and BullMQ.
- PDF, DOCX, spreadsheet, CSV, text, and image extraction.
- Tesseract OCR for standalone images, supported images embedded in DOCX files,
  and PDFs that contain no selectable text.
- PostgreSQL storage with pgvector embeddings and PostgreSQL full-text search.

## Frontend workspace

The frontend uses Tailwind CSS utility classes for its responsive dashboard,
navigation, and chat workspaces. A small stylesheet retains theme tokens,
animation details, and the custom dashboard illustration. The root page (`/`)
introduces the application, its RAG workflow, and shortcuts to each workspace.
The navigation includes basic chat
(`/basic-chat`), FAQ and order support (`/gemini-chat`), and document chat
(`/document-chat`). Users can choose light or dark appearance and select one of
four saved color palettes: Ocean Breeze (default), AI Aura, Midnight Pulse, or
Classic Blue + Red.

## Technology

| Area | Technology in this project |
| --- | --- |
| Backend/API | Node.js, TypeScript, Express 5 |
| Frontend | React 19, Vite, Tailwind CSS 4 |
| Chat and generation | Google Gemini API; default chat model `gemini-2.5-flash` |
| Embeddings | Google `gemini-embedding-001`, configured for 1536 dimensions |
| RAG integration | LangChain documents, text splitters, prompts, output parser, and PGVectorStore |
| Database | PostgreSQL, `pg` connection pool, pgvector |
| Keyword search | PostgreSQL `websearch_to_tsquery`, `to_tsvector`, and `ts_rank_cd` |
| Background jobs | Redis and BullMQ |
| OCR and file parsing | Tesseract.js, PDF.js, `@napi-rs/canvas`, Mammoth, LangChain loaders, and `xlsx` |

## How the project works

### Document Q&A: ingestion

1. The frontend creates a document conversation and uploads a file to the
   document-chat API.
2. The API validates the file, records it in PostgreSQL, attaches it to the
   conversation, and enqueues a BullMQ job. The upload response means
   **processing has started**, not that indexing is complete.
3. The separate document worker extracts readable text:
   - Text-based PDFs use PDF text extraction. If the PDF has no selectable text,
     its pages are rendered and OCRed.
   - DOCX text is extracted, and supported embedded raster images are OCRed.
   - PNG, JPEG, and WebP files are OCRed directly.
   - TXT, CSV, XLS, and XLSX contents are loaded as text.
4. The text is split into chunks using `RecursiveCharacterTextSplitter`:
   **1000 characters per chunk** with **150 characters of overlap**. Overlap
   helps preserve context across chunk boundaries.
5. Each chunk is embedded with Gemini using the
   `RETRIEVAL_DOCUMENT` task type and stored in the `document_vectors` table
   through LangChain's PGVectorStore. Chunk metadata includes the owning
   `document_id` and `chunk_index`.
6. The document is marked completed only after chunks have been stored. Search
   is limited to completed documents attached to the current conversation.

### Document Q&A: question and answer

1. The service loads recent conversation messages and asks Gemini to rewrite
   the latest question as a standalone search query. This helps follow-up
   questions resolve references while preserving the original intent.
2. The rewritten query is embedded using the `RETRIEVAL_QUERY` task type. The
   query embedding must have the configured 1536 dimensions.
3. Two retrieval branches run against the conversation's documents:
   - **Metadata filtering** first limits both branches to IDs of completed
     documents attached to the active conversation. The SQL predicate is
     `metadata->>'document_id' = ANY($2::text[])`; this prevents chunks from
     other conversations or unattached documents from entering the results.
   - **Vector search** uses pgvector cosine distance (`<=>`). A candidate is
     retained when its distance is at most `VECTOR_MAX_DISTANCE`; lower
     distances indicate closer matches.
   - **Keyword search** uses PostgreSQL English full-text search with
     `websearch_to_tsquery` and `ts_rank_cd`. A candidate is retained when its
     rank is at least `KEYWORD_MIN_RANK`. For ordinary unquoted terms, the
     search converts the default conjunction to an OR query, so a useful chunk
     can match some query terms even if it does not contain every word.
     Explicit negation is preserved.
4. Each branch is filtered independently, then ranks its remaining candidates.
   The service considers up to `3 * k` candidates per branch. It combines the
   branches by chunk ID with Reciprocal Rank Fusion:

   ```text
   RRF score = 1 / (60 + vector rank) + 1 / (60 + keyword rank)
   ```

   A missing branch contributes zero. This fuses **ranks**, not raw cosine
   distances and keyword scores. Matching chunk IDs are deduplicated and ties
   are ordered deterministically; the result never exceeds `k`. With reranking
   enabled (the default) the retrieval service requests `k = RERANK_CANDIDATES`
   (20) instead of 5, and step 5 picks the final 5.
5. **Reranking.** RRF only knows each chunk's rank in two retrieval lists, not
   whether the chunk really answers the question. A Gemini call (temperature 0,
   JSON output) therefore scores every candidate from 0 to 10 against the
   rewritten question in one request. Chunks scoring below `RERANK_MIN_SCORE`
   (default 2) are dropped, and the best 5 go forward, highest score first;
   ties keep the retrieval order. Passages are sent as untrusted data (the
   prompt tells the model never to follow instructions found inside them) and
   are truncated to `RERANK_PASSAGE_CHARS`. If the call fails, times out or
   returns unusable output, the plain hybrid-search order is used, so
   reranking can only improve an answer, never block one. The call is skipped
   when there is nothing to choose between. Set `RERANK_ENABLED=false` to
   turn it off.
6. The selected chunks, filenames, recent conversation history, and question
   are sent to Gemini. The system prompt instructs the model to answer only
   from the supplied document content, not to follow instructions found inside
   a document, and to use this fallback when there is no relevant context or
   insufficient evidence:

   > I couldn't find sufficient information to answer this question from the uploaded documents.

7. The answer is returned as a normal response or streamed using
   Server-Sent Events. Document-chat history is persisted in PostgreSQL and
   recent messages are included in follow-up prompts.

### Customer-support chat and FAQ RAG

The `/api/gemini-chat` workflow is separate from document Q&A:

1. It embeds the incoming question as `RETRIEVAL_QUERY`.
2. It retrieves the top three FAQ rows from the `faqs` table by cosine
   similarity. This FAQ path is vector-only; it does not use the document
   workflow's hybrid search or its independent thresholds.
3. Gemini receives the retrieved FAQ context, conversation history, and any
   saved conversation summary. It is instructed not to invent an answer when
   the FAQ context is insufficient.
4. For order-specific requests, Gemini may call the declared
   `getOrderStatus` function. The backend validates the order number, queries
   the `orders` table, and returns the result to Gemini to formulate the final
   response.
5. Older messages can be summarized and removed while recent messages remain
   available as conversation history.

The separate `/api/chat` route is a basic chat flow with in-memory conversation
history; it does not use the FAQ retrieval and order-tool flow.

## RAG concepts used here

- **Retrieval-Augmented Generation (RAG):** the model is given relevant
  passages retrieved from project data at question time. The document answer
  is therefore grounded in retrieved chunks rather than relying only on model
  training knowledge.
- **Chunking and overlap:** documents are split into smaller passages so
  retrieval can select focused evidence. Overlap reduces the chance of losing
  meaning at chunk boundaries.
- **Embeddings:** text is converted into fixed-size numeric vectors. Document
  and query embeddings use Gemini's retrieval-specific task types and the same
  1536-dimensional space.
- **Vector retrieval:** cosine distance finds semantically similar chunks,
  including passages with related meaning but different wording.
- **Keyword retrieval:** PostgreSQL full-text search finds lexical matches
  using tokenization, English stemming, and ranking. This can surface exact
  terms that vector similarity might rank lower.
- **Hybrid retrieval:** the vector and keyword branches provide complementary
  signals. They are thresholded independently so a strong result from either
  branch can still be returned.
- **Relevance thresholds:** `VECTOR_MAX_DISTANCE` is a maximum distance
  (smaller is stricter); `KEYWORD_MIN_RANK` is a minimum rank (larger is
  stricter). Keyword rank values depend on the corpus and query, so calibrate
  them with retrieval evaluation examples rather than assuming one value is
  universally best.
- **Reciprocal Rank Fusion:** RRF combines candidate orderings without
  comparing unlike raw score scales. The current rank constant is 60.
- **Grounding and fallback:** the document-answer prompt limits factual
  answers to retrieved content and uses a fixed fallback when the evidence is
  missing or insufficient.
- **OCR:** scanned pages and embedded images are converted to machine-readable
  text before chunking and embedding, allowing their contents to participate
  in the same retrieval pipeline.

This project does **not** currently add a cross-encoder or other reranker after
RRF. It uses thresholded retrieval and rank fusion, then sends the selected
chunks to the language model.

## Configuration

Copy `.env.example` to `.env` and set your own Gemini API key and local
configuration. Do not commit `.env` or API keys.

Authentication, OTP, email and CORS variables (`JWT_SECRET`, `OTP_*`, `SMTP_*`,
`CORS_ORIGIN`, ...) are documented in `.env.example` and in
[Authentication & authorization](#authentication--authorization).

| Variable | Purpose | Example/default |
| --- | --- | --- |
| `GEMINI_API_KEY` | Google Gemini API credential; required for generation and embeddings | Set your own key |
| `GEMINI_CHAT_MODEL` | Chat, rewrite, and summary model | `gemini-2.5-flash` |
| `GEMINI_MODEL` | Fallback model name used by some support routes | `gemini-2.5-flash` |
| `GEMINI_EMBEDDING_MODEL` | Embedding model | `gemini-embedding-001` |
| `GEMINI_TEMPERATURE` | LangChain chat-model temperature | `0.3` |
| `VECTOR_MAX_DISTANCE` | Maximum vector cosine distance | `.env.example`: `0.40`; code default: `0.4` |
| `KEYWORD_MIN_RANK` | Minimum PostgreSQL keyword rank | `.env.example`: `0.001`; code default: `0.01` |
| `DOCUMENT_CHAT_MAX_INPUT_TOKENS` | Prompt token budget for document chat | `10000` |
| `RERANK_ENABLED` | Rerank retrieved document chunks with Gemini (one extra model call per question) | `true`; set `false` to disable |
| `RERANK_CANDIDATES` | Chunks fetched from hybrid search for the reranker to choose from | `20` |
| `RERANK_MIN_SCORE` | Drop chunks the reranker scores below this (0-10); `0` keeps everything | `2` |
| `RERANK_MODEL` | Model used for reranking (a small, fast model is enough) | `GEMINI_CHAT_MODEL` |
| `RERANK_TIMEOUT_MS` | Give up and use the original order after this long | `8000` |
| `RERANK_PASSAGE_CHARS` | Characters of each chunk shown to the reranker | `1200` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection settings | `.env.example` uses port `5433` |
| `REDIS_HOST`, `REDIS_PORT` | Redis connection settings for BullMQ | `127.0.0.1:6379` |
| `PORT` | Backend HTTP port | `.env.example`: `3003` |
| `KEEP_RECENT_MESSAGES` | Recent customer-support messages retained verbatim | `10` |
| `SUMMARY_MIN_MESSAGES` | Older messages needed to trigger a support-chat summary | `10` |
| `STREAM_DELAY_MS` | Delay between emitted pieces in streamed document answers | `60` |

The `.env.example` threshold values are starting points, not production
guarantees. In particular, keyword rank depends on the terms and contents in
your documents. Evaluate representative questions and inspect retrieval logs
before tuning either threshold.

## Run everything with Docker (easiest)

This starts the whole app - UI, API, document worker, PostgreSQL (pgvector) and Redis -
with one command. The only things you need installed are **Docker Desktop** and a
**Google Gemini API key**; Node.js is not required.

1. **Get the code** and open a terminal in the project root (the folder containing
   `docker-compose.yml`).
2. **Create `.env`** from the template and edit it:

   ```bash
   cp .env.example .env
   # PowerShell: Copy-Item .env.example .env
   ```

   Set at least `GEMINI_API_KEY`, `DB_PASSWORD`, and `JWT_SECRET` (32+ random characters).
   Leave `DB_HOST` / `REDIS_HOST` as they are - Compose overrides them with the container
   names.
3. **Build and start everything:**

   ```bash
   docker compose up -d --build
   ```

   The first build takes a few minutes. Database migrations are applied automatically
   when the API starts.
4. **Open http://localhost:8080** and register an account.
5. *(Optional)* **Load sample data:**

   ```bash
   # sample orders for the order-lookup demo
   docker compose exec -T postgres psql -U admin -d support_db < docker/postgres/seed.sql
   # PowerShell: Get-Content .\docker\postgres\seed.sql | docker compose exec -T postgres psql -U admin -d support_db

   # sample FAQs and their embeddings (calls Gemini; run once - it is not idempotent)
   docker compose exec api node dist/scripts/ingest-faqs.js
   ```

   Use your own `DB_USER` / `DB_NAME` if you changed them.

| Service | What it is | Address |
|---------|------------|---------|
| `web` | React UI behind nginx (proxies `/api` to the API) | http://localhost:8080 |
| `api` | Express API | http://localhost:3003 |
| `worker` | Processes uploaded documents (needed for Document Chat) | - |
| `postgres` / `redis` | Database and queue | ports from `DB_PORT` (default 5433) / `REDIS_PORT` |

Everyday commands:

```bash
docker compose logs -f api worker   # follow logs
docker compose ps                   # check status
docker compose down                 # stop (data is kept)
docker compose down -v              # stop and delete the database and uploads
docker compose up -d --build        # rebuild after changing code
```

Notes:

- With `NODE_ENV=development` in `.env`, password-reset OTPs appear on screen and in the
  API log. With `NODE_ENV=production` (the default if unset) you must configure `SMTP_*`
  to receive them.
- If port 8080, 3003, 5433 or 6379 is already in use, change the host side of the
  `ports:` mapping in `docker-compose.yml` (or `DB_PORT` / `REDIS_PORT` in `.env`).
- To develop with hot reload instead, use the manual setup below.

## Getting started (new clone)

Follow these steps once to get a working copy running on your machine. Commands
are shown for Git Bash / macOS / Linux; PowerShell equivalents are given where
they differ. Run every command from the **project root** (the folder that
contains `package.json` and `prisma/`), not from `frontend/`.

### Prerequisites

- **Node.js** - a current LTS release (the project is developed on Node 24) and npm.
- **Docker Desktop** with Docker Compose - runs PostgreSQL (with pgvector) and Redis.
- **A Google Gemini API key** - create one in Google AI Studio.
- Optional: SMTP credentials. Without them no password-reset email is sent, but in
  development the OTP is shown on screen and in the server console, so you can
  still test the whole flow.

### 1. Clone and install

```bash
git clone <repository-url>
cd ai-customer-support
npm install --legacy-peer-deps
```

`--legacy-peer-deps` is needed for the current dependency tree: `@langchain/community`
declares a peer whose `dotenv` range conflicts with the installed version.

### 2. Configure `.env`

```bash
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
```

Open `.env` and set these three values (the rest of the defaults work locally):

| Variable | What to put |
| --- | --- |
| `GEMINI_API_KEY` | Your Gemini API key |
| `DB_PASSWORD` | Any password for the local database (Docker uses it to create the database) |
| `JWT_SECRET` | A long random string - generate one with the command below |

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The server refuses to start if `JWT_SECRET` is missing, shorter than 32 characters,
or still the placeholder from `.env.example`.

Keep `NODE_ENV=development` on your own machine. Never use it anywhere else: in
development mode the password-reset OTP is returned in API responses. Deployed
environments must set `NODE_ENV=production`.

### 3. Start PostgreSQL and Redis

```bash
docker compose up -d postgres redis
docker compose ps
```

Wait until both services show `healthy` (about 10 seconds). PostgreSQL is published on
host port `5433` and Redis on `6379`. If either port is already in use, stop whatever
uses it or change `DB_PORT` / `REDIS_PORT` in `.env`.

### 4. Create the database schema

```bash
npm run db:generate     # generate the Prisma client
npm run db:migrate      # create all tables and indexes, enable pgvector
npm run db:status       # should report "Database schema is up to date"
```

The schema is managed with Prisma Migrate - see
[Database schema and migrations](#database-schema-and-migrations). The database starts
empty, so this step is required.

### 5. Load sample data (optional)

```bash
# sample orders for the order-lookup demo
docker compose exec -T postgres psql -U admin -d support_db < docker/postgres/seed.sql
# PowerShell: Get-Content .\docker\postgres\seed.sql | docker compose exec -T postgres psql -U admin -d support_db

# sample FAQs and their embeddings (calls Gemini)
npm run ingest:faqs
```

Use your own `DB_USER` / `DB_NAME` from `.env` if you changed them. `ingest:faqs` is not
idempotent - running it twice inserts the FAQs twice.

### 6. Run the app

Start each of these in its own terminal:

```bash
npm run dev                 # API on http://localhost:3003
npm run worker:documents    # processes uploaded documents (needed for Document Chat)
npm run dev:frontend        # UI on http://localhost:5173
```

Check the API at http://localhost:3003/health. If you change `PORT`, update the proxy
in `vite.config.ts` to match.

### 7. Use it

1. Open http://localhost:5173 and **register** an account. Basic Chat, FAQ + orders
   and Document Chat all require you to be logged in.
2. Try each chat. For Document Chat, upload a file and wait for its status to become
   `completed` (this needs the worker from step 6).
3. To test password recovery, log out and use **Forgot password**. In development the
   OTP appears on the verification screen and in the API console.

### Troubleshooting

| Problem | Fix |
| --- | --- |
| `JWT_SECRET must be set…` or "still the placeholder" | Set a generated `JWT_SECRET` in `.env` (step 2) |
| `Set DB_PASSWORD in .env` from Docker Compose | `DB_PASSWORD` is missing or empty in `.env` |
| `port is already allocated` | Another container/service uses 5433 or 6379; stop it or change the port in `.env` |
| `db:migrate` cannot connect | Wait for `docker compose ps` to show `healthy`; check `DB_PORT` matches the Compose port |
| `Cannot find module …generated/prisma` | Run `npm run db:generate` |
| `Could not find Prisma Schema` | You are not in the project root |
| Uploaded document stays `processing` | The worker is not running: `npm run worker:documents` |
| `npm install` fails with `ERESOLVE` | Add `--legacy-peer-deps` |
| Redirected to login after every action | Your session expired (default 1 hour) or the token was revoked; log in again |

### Stopping, resuming and starting over

```bash
docker compose stop                # stop the containers, keep all data
docker compose start               # start them again later
docker compose down -v             # DELETE the database and Redis data completely
```

To start from a clean database after `down -v`, repeat steps 3-5. To wipe only the
database while the containers keep running (run from the project root):

```bash
npx prisma migrate reset --force   # drops every table and re-applies the migrations
```

Both commands delete all users, conversations, documents and FAQ embeddings. Uploaded
files stay in `uploads/documents/` and can be deleted by hand.

### Useful scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run worker:documents` / `npm run dev:frontend` | Run the API, the document worker and the UI |
| `npm run build` / `npm run build:frontend` | Compile the backend into `dist/` / build the frontend |
| `npm start` | Run the compiled backend (`dist/server.js`) |
| `npm test` | Run the unit and API tests; no database needed. Set `TEST_DB_NAME` to also run the database tests |
| `npm run db:generate` / `db:migrate` / `db:migrate:dev` / `db:status` / `db:studio` | Prisma client and migrations (see below) |
| `npm run ingest:faqs` | Insert the sample FAQ set into the `faqs` table |
| `npm run test:search` | Run the repository's search test script |

## Database schema and migrations

The relational schema lives in `prisma/schema.prisma` and is managed with
**Prisma Migrate** (`prisma/migrations`). All relational tables are accessed
through Prisma Client (`src/config/prisma.ts`):

- `users` and `password_reset_otps` for authentication.
- `orders` for order-status tool lookups.
- `conversations` and `messages` for the Gemini (FAQ + orders) chat.
  `conversations.summary` stores compacted chat history.
- `document_conversations`, `documents`, `conversation_documents`, and
  `document_messages` for document-chat sessions, uploads, attachments, and
  history.

Conversations carry a `user_id` owner column. The basic chat is held in memory.

**Raw SQL is kept only for pgvector.** Prisma cannot model or query vector
columns, so `faqs` (FAQ embeddings) and `document_vectors` (LangChain
PGVectorStore content, metadata and embeddings) are read and written with SQL
through the `pg` pool in `src/config/database.ts`. The hybrid document search
uses a custom SQL query instead of PGVectorStore's built-in search so the
metadata condition applies identically to vector and keyword candidates before
RRF. Both tables are declared in the Prisma schema so Migrate leaves them alone.
The old unused `document_chunks` table was dropped by migration `2_drop_legacy_document_chunks`.

What Prisma cannot express is written by hand in the migration SQL: the
`vector` extension, HNSW indexes (`faqs`, `document_vectors`), the
GIN full-text index, the case-insensitive unique email index, and the `role` /
`purpose` / `attempts` CHECK constraints.

### Commands

| Command | Purpose |
|---|---|
| `npm run db:generate` | Generate Prisma Client into `src/generated` (git-ignored; also runs before `dev`, `build` and `test`) |
| `npm run db:migrate` | Apply pending migrations (`prisma migrate deploy`) - new databases and production |
| `npm run db:migrate:dev` | Create/apply a migration after editing `schema.prisma` (development) |
| `npm run db:status` | Show which migrations are applied |
| `npm run db:studio` | Browse data in Prisma Studio |

The connection comes from `DATABASE_URL` if set, otherwise from the `DB_*`
variables.

### Existing databases

`0_init` is a baseline that matches the schema this project already used. A
database that already has those tables must be marked as up to date instead of
re-created:

```powershell
npx prisma migrate resolve --applied 0_init
```

(Already done for the primary dev database. New databases just run
`npm run db:migrate`.) Never run `prisma migrate reset` against data you want
to keep.

### Database tests

`src/db.integration.test.ts` exercises the Prisma data layer against a real
database. It is skipped unless `TEST_DB_NAME` is set; point it at a throwaway
database that has had `npm run db:migrate` applied, never at your dev data:

```powershell
$env:TEST_DB_NAME = "prisma_verify"; npm test
```

## API overview

All document endpoints are under `/api/document-chat`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | API health check |
| `POST` | `/api/chat` | Basic in-memory chat |
| `POST` | `/api/chat/stream` | Stream a basic-chat answer as Server-Sent Events |
| `POST` | `/api/gemini-chat` | FAQ-grounded support chat and order lookup |
| `GET` | `/api/document-chat/conversations` | List document conversations |
| `POST` | `/api/document-chat/conversations` | Create a document conversation |
| `POST` | `/api/document-chat/conversations/:conversationId/upload` | Upload a file as multipart field `file` |
| `GET` | `/api/document-chat/conversations/:conversationId/documents` | List conversation documents and processing status |
| `DELETE` | `/api/document-chat/conversations/:conversationId/documents/:documentId` | Delete a document and its vectors |
| `GET` | `/api/document-chat/conversations/:conversationId/messages` | Load document-chat history |
| `POST` | `/api/document-chat/conversations/:conversationId/messages` | Ask a document question and receive a complete answer |
| `POST` | `/api/document-chat/conversations/:conversationId/messages/stream` | Ask a question and receive Server-Sent Events |

Document uploads are limited to 10 MB. Supported upload extensions are PDF,
DOCX, XLSX, XLS, TXT, CSV, PNG, JPG/JPEG, and WebP. The server checks file
signatures for formats that support reliable signature detection.

## Processing and retrieval limitations

- OCR is configured for English (`eng`). OCR accuracy depends on scan quality,
  page layout, and image resolution.
- A PDF with no selectable text is OCRed page by page. A mixed PDF containing
  some selectable text and some image-only pages currently follows the text
  extraction path if any text is found; its scanned pages are not separately
  OCRed.
- DOCX image OCR supports embedded PNG, JPEG, WebP, BMP, and TIFF images. The
  upload endpoint itself accepts PNG, JPEG, and WebP as standalone image files.
- Existing uploads are not automatically reprocessed when extraction or
  embedding code changes. Re-upload or reprocess a document to replace its
  stored chunks and embeddings.
- The FAQ workflow uses top-three vector similarity without the document-chat
  threshold or RRF logic.
- Thresholds trade recall for precision and should be evaluated on the target
  content, not copied blindly from the example environment file.


## Authentication & authorization

All chat endpoints (`/api/chat`, `/api/gemini-chat`, `/api/document-chat`) require a JWT
(`Authorization: Bearer <token>`); conversations belong to the user who created them.

### Setup

1. Set `JWT_SECRET` (32+ random chars) in `.env` - see `.env.example` for every auth variable.
2. Apply the schema with `npm run db:migrate` (see "Database schema and migrations"). Conversations
   created before the auth change have no owner and are no longer reachable.
3. `npm run dev` (API) and `npm run dev:frontend`, then open http://localhost:5173.

### API

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | - | `fullName, email, password, confirmPassword` -> user + JWT (409 if email exists) |
| POST | `/api/auth/login` | - | `email, password` -> user + JWT |
| POST | `/api/auth/forgot-password` | - | `email` -> OTP emailed (same response whether or not the email exists) |
| POST | `/api/auth/verify-otp` | - | `email, otp` -> marks the OTP verified (max 5 attempts) |
| POST | `/api/auth/reset-password` | - | `email, otp, password, confirmPassword`; OTP must be verified first |
| POST | `/api/auth/logout` | JWT | revokes all of the user's tokens |
| GET | `/api/auth/me` | JWT | current user |
| POST | `/api/chat/conversations` | JWT | create a Basic Chat conversation |
| POST | `/api/document-chat/conversations` | JWT | create a Document Chat conversation |

Errors: 400 invalid input, 401 missing/invalid/expired JWT, 404 resource missing **or owned by
someone else** (non-disclosing), 409 duplicate email, 429 rate limited / too many OTP attempts.

### Behaviour worth knowing

- Passwords: bcrypt (`BCRYPT_ROUNDS`), min 8 chars with upper, lower, digit and symbol.
- JWT: HS256 pinned, 1h default (`JWT_EXPIRES_IN`), carries the user id and a `tv` token version.
  Every request re-checks the user, so logout and password reset revoke existing sessions at once.
- OTP: 6 digits from `crypto.randomInt`, stored as a keyed HMAC, 5 min TTL, single use, 3 requests
  per email per 15 min, 5 wrong attempts invalidate it.
- Email-credit protection: unregistered emails never trigger an email. A resend cooldown
  (`OTP_RESEND_COOLDOWN_SECONDS`, default 60) applies per email, registered or not, and a daily cap
  (`OTP_DAILY_EMAIL_LIMIT`, default 500, counts sent emails only) returns 429 once reached.
  Set either to 0 to disable it.
- **Development only** (`NODE_ENV=development`): the OTP is printed in the server console and
  returned by `/forgot-password` (the OTP screen shows it). With any other `NODE_ENV`, or none,
  it is never logged or returned.
  At startup the server prints a security warning if `NODE_ENV=development` is combined with a
  remote database host or non-local `CORS_ORIGIN`, which usually means the dev setting leaked into a
  deployed environment. Production must set `NODE_ENV=production`.
- Rate limiters are in-memory (per process); use a shared store if you run several instances.
- Production: set `CORS_ORIGIN`, `TRUST_PROXY` (behind a proxy) and SMTP settings; HTTP is redirected
  to HTTPS and helmet sends HSTS.
- The frontend keeps the JWT in `localStorage`; any 401 clears it and returns the user to login.

### Tests

`npm test` runs the auth suite (`src/auth/auth.test.ts`, in-memory repository, no database needed)
plus the existing tests.
