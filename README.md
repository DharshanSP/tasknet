# TaskNet Social

A mini social post application: create an account, share text and/or image posts, browse a public
feed, like posts, and comment on them.

Inspired by the Social page of the TaskPlanet app (dark, mobile-first feed UI) and built with
**React + Vite + plain CSS** on the frontend and **Node.js + Express + MongoDB** on the backend.

## Live links

- **Frontend:** https://tasknet-social.vercel.app
- **Backend API:** https://tasknet-api-8ynj.onrender.com/api
- **API health:** https://tasknet-api-8ynj.onrender.com/api/health
- **Repository:** https://github.com/DharshanSP/tasknet

The live demo is seeded with the sample data below — log in with `demo@example.com` /
`secret123` or create your own account. The backend runs on Render's free plan, so the first
request after a period of inactivity can take up to a minute while the instance wakes up.

## Features

- **Accounts**: sign up and log in with email + password, display name and unique username.
  Passwords are hashed with bcrypt and sessions use JWTs (stored in `localStorage`, 7-day expiry,
  restored on refresh via `GET /api/auth/me`).
- **Posts**: create a post with text, an image, or both. Images are resized/compressed in the
  browser (canvas, JPEG, max 1080px, ~600KB target) and stored as base64 data URIs in MongoDB.
- **Public feed**: no login required to browse. Keyset cursor pagination drives infinite scroll
  (with a "Load more posts" fallback), plus debounced search over post text and author names.
- **Views / filters**: All Post (latest), Most Liked, Most Commented, and My Posts.
- **Likes**: toggle like; "Liked by @user1, @user2 and N others" from stored usernames; counts
  update optimistically and roll back on failure.
- **Comments**: open a post's thread to read (paginated, 50 at a time) and add comments; the feed
  shows a preview of the two newest comments and the total count updates instantly.
- **Sharing**: native share sheet on mobile, clipboard copy on desktop.
- **UI**: dark navy theme, responsive layout, mobile bottom navigation, floating create button,
  account dialog, skeleton loaders, empty states and toast notifications.

## Tech stack

| Layer     | Choices |
| --------- | ------- |
| Frontend  | React 18, React Router 6, Axios, react-hot-toast, Vite 6, plain CSS |
| Backend   | Node.js (>=20), Express 4, Mongoose 8, JWT, bcryptjs, Zod, Helmet, CORS, express-rate-limit |
| Database  | MongoDB (2 collections: `users`, `posts`) — MongoDB Atlas in production |
| Testing   | In-memory API smoke test (`mongodb-memory-server`) + optional browser flow |
| Hosting   | Vercel (frontend), Render (backend), MongoDB Atlas (database) |

> The Vite build pins Rollup to `@rollup/wasm-node` via an npm override so the production build
> works even on Windows machines where native `.node` binaries are blocked by Application Control
> policy. It is equivalent to the native Rollup build, just slightly slower.

## Architecture

### System overview

```mermaid
flowchart LR
  User["User's browser"] -->|"1. Loads SPA assets"| Vercel["Vercel<br/>React static build (dist/)"]
  User -->|"2. JSON /api requests + JWT"| Render["Render Web Service<br/>Express REST API"]
  Render -->|"Mongoose"| Atlas[("MongoDB Atlas<br/>users + posts")]
  Vercel -.->|"SPA calls /api via VITE_API_URL"| Render
  Repo["GitHub main<br/>DharshanSP/tasknet"] -->|"auto deploy frontend/"| Vercel
  Repo -->|"auto deploy backend/"| Render
```

The repository is a monorepo:

- **`frontend/`** is built with Vite and deployed to Vercel as static files. `vercel.json` rewrites
  all paths to `index.html` so React Router routes such as `/login` and `/signup` work on refresh.
  The browser calls the API at `VITE_API_URL` (production) or through the Vite dev proxy `/api`
  (local development).
- **`backend/`** is an Express app deployed to Render. It exposes `/api/auth`, `/api/posts` and
  `/api/health`, and connects to MongoDB Atlas through Mongoose.
- **MongoDB Atlas** holds the only two collections: `users` and `posts`. Likes and comments are
  embedded in each post document, so the feed is a single-collection read.

### Request lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (React SPA)
  participant V as Vercel
  participant R as Render (Express)
  participant M as MongoDB Atlas
  B->>V: GET / (HTML, JS, CSS)
  V-->>B: index.html + hashed assets
  B->>R: GET /api/auth/me (Bearer token if stored)
  B->>R: GET /api/posts?limit=6&sort=latest
  R->>R: Helmet → CORS → rate limit → JSON → route auth → Zod validation
  R->>M: Post.find(filter).sort(...).limit(limit + 1)
  M-->>R: matching post documents
  R-->>B: { posts, nextCursor, hasMore }
  B->>R: POST /api/posts/:id/like (Bearer JWT)
  R->>M: Load post, toggle embedded like, update likesCount
  R-->>B: { liked, likesCount, likedBy }
```

1. **Authentication**: `POST /api/auth/signup` hashes the password with bcrypt and returns a 7-day
   JWT. `AuthProvider` stores the token in `localStorage` and restores the session on refresh with
   `GET /api/auth/me`. Axios attaches `Authorization: Bearer <token>` to every request.
2. **Reading the feed**: `GET /api/posts` is public and accepts optional auth so each post includes
   the viewer's `isLiked` state. Query parameters support search (`q`), sorting
   (`latest | liked | commented`), `author=me`, and keyset `cursor` pagination with `limit + 1`
   lookahead to compute `hasMore` without a count query. Feed previews include the two newest
   comments.
3. **Writing data**: post creation, like toggles, and comment creation require a valid JWT. Zod
   schemas validate payloads (text lengths, image data URI type/size); controllers maintain the
   denormalized `likesCount` / `commentsCount` counters in the same update as the embedded writes.
4. **Image pipeline**: the browser resizes and re-encodes selected images to JPEG on a canvas
   (max 1080px, ~600KB target), sends a base64 data URI inside the post JSON, and the API validates
   and stores it in the `posts` collection.
5. **Error handling and safety**: Helmet headers, a strict CORS allowlist (configured `CLIENT_URL`
   plus `*.vercel.app` previews), rate limits on `/api` and auth endpoints, a 2MB JSON body cap,
   and a central error handler that never leaks stack traces or password hashes.

### Data model

```mermaid
erDiagram
  USERS ||--o{ POSTS : authors
  USERS {
    ObjectId _id
    string name
    string username
    string email
    string passwordHash
    Date createdAt
    Date updatedAt
  }
  POSTS {
    ObjectId _id
    ObjectId author
    string authorName
    string authorUsername
    string text
    string image
    array likes
    array comments
    number likesCount
    number commentsCount
    Date createdAt
    Date updatedAt
  }
```

- `posts.author` references `users._id`; author name and username are denormalized onto the post
  for search and sorting without a join/lookup.
- `posts.likes` stores `{ user, username }` and `posts.comments` stores
  `{ _id, user, username, text, createdAt }`. Usernames are embedded so the feed can render
  "Liked by @..." and comments without extra queries.
- Indexes support the latest/liked/commented feed sorts, author feeds, and author-based searches.

### Deployment topology

```mermaid
flowchart TB
  Dev["Developer push to main"] --> GH["GitHub: DharshanSP/tasknet"]
  GH -->|"Root: frontend<br/>npm run build → dist/"| Vercel["Vercel Project<br/>SPA rewrites"]
  GH -->|"Root: backend<br/>npm install → npm start"| Render["Render Web Service<br/>health check /api/health"]
  Render -->|"MONGODB_URI"| Atlas[("MongoDB Atlas<br/>tasknet_social")]
  Vercel -->|"VITE_API_URL"| Render
  Render -->|"CLIENT_URL allowlist"| Vercel
```

| Component | Platform | Configuration |
| --------- | -------- | ------------- |
| Frontend  | Vercel   | Root `frontend`, build `npm run build`, output `dist`, env `VITE_API_URL=https://<backend>/api` |
| Backend   | Render   | Root `backend`, build `npm install`, start `npm start`, health check `/api/health`, env `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` |
| Database  | MongoDB Atlas | Database `tasknet_social`, user with read/write access, network access for Render |

## Project structure

```
tasknet/
├─ frontend/
│  ├─ public/favicon.svg
│  ├─ src/
│  │  ├─ api/client.js              # Axios instance + JWT interceptor
│  │  ├─ components/                # Header, Composer, PostCard, CommentSection, ...
│  │  ├─ context/                   # AuthContext / AuthProvider + context object
│  │  ├─ hooks/useAuth.js
│  │  ├─ pages/                     # Feed, Login, Signup
│  │  ├─ styles/                    # global.css, auth.css, feed.css, post.css
│  │  └─ utils/                     # image compression, validation, time, errors
│  ├─ vercel.json                   # SPA rewrite for Vercel
│  └─ vite.config.js                # /api dev proxy -> http://localhost:5000
├─ backend/
│  ├─ scripts/smoke.mjs             # End-to-end API smoke test (34 checks, in-memory DB)
│  ├─ scripts/dev-memory.mjs        # Local API backed by an ephemeral in-memory MongoDB
│  └─ src/
│     ├─ app.js                     # Express app wiring (kept separate for tests)
│     ├─ server.js                  # Startup + graceful shutdown
│     ├─ config/                    # env.js, db.js
│     ├─ middleware/                # auth, validation, error handling
│     ├─ models/                    # User, Post
│     ├─ routes/                    # /api/auth, /api/posts
│     ├─ controllers/               # auth.controller, post.controller
│     └─ utils/                     # Zod schemas, cursor encoding, async wrapper
└─ README.md
```

## API overview

Base URL: `/api`. Authenticated routes expect `Authorization: Bearer <token>`.

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| GET  | `/health` | – | Service health check |
| POST | `/auth/signup` | – | Create account → `{ token, user }` |
| POST | `/auth/login` | – | Log in with email or username + password → `{ token, user }` |
| GET  | `/auth/me` | ✔ | Current user |
| GET  | `/posts` | optional | Public feed. Query: `limit` (1–30, default 6), `sort=latest\|liked\|commented`, `q`, `author=me`, `cursor` |
| POST | `/posts` | ✔ | Create a post `{ text?, image? }` (at least one required) |
| POST | `/posts/:id/like` | ✔ | Toggle like → `{ liked, likesCount, likedBy }` |
| GET  | `/posts/:id/comments` | – | Comments for a post. Query: `limit` (1–100), `after=<commentId>` |
| POST | `/posts/:id/comments` | ✔ | Add comment `{ text }` → `{ comment, commentsCount }` |

Feed responses: `{ posts, nextCursor, hasMore }`. Each post includes
`id, author{ id, name, username }, text, image, likesCount, commentsCount, likedBy, isLiked,
comments` (last two comments as preview), `createdAt`.

### Data model notes

- **Users**: `name`, unique `username`, unique `email`, `passwordHash`, timestamps.
- **Posts**: `author` ref, denormalized `authorName`/`authorUsername` for search/sorting,
  `text`, `image` (base64 data URI), embedded `likes[{ user, username }]` and
  `comments[{ user, username, text, createdAt }]`, plus maintained `likesCount` and
  `commentsCount` counters. Indexes support latest/liked/commented feed sorts, author feeds and
  text search regex scans.
- **Pagination**: cursor (keyset) pagination rather than skip/limit, so pages stay stable when
  new posts arrive. Ties on the sort value are broken by `_id`.

## Local development

### Prerequisites

- Node.js 20+ and npm
- A MongoDB connection string (MongoDB Atlas free cluster or any MongoDB instance). No local
  MongoDB install is required for the smoke test or the in-memory dev mode.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
# edit .env and set MONGODB_URI (and JWT_SECRET)
npm run dev
```

The API listens on `http://localhost:5000` by default.

No database handy? Run the API against an ephemeral in-memory MongoDB:

```bash
npm run dev:memory   # API on :5000 with an empty database, wiped on exit
```

Run the API smoke test (no Atlas credentials needed; downloads an ephemeral MongoDB binary on
first run):

```bash
npm run smoke        # 34 checks: auth, feed, posts, likes, comments, sorting, search, pagination
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173 (proxies /api to http://localhost:5000)
```

Other scripts: `npm run lint`, `npm run build`, `npm run preview`.

### Demo data

With the API running (for example via `npm run dev:memory`), seed sample users, posts, likes and
comments:

```bash
cd backend
npm run seed         # skips seeding if Maya already has posts

# seed a different API (the live deployment is already seeded with this data):
API_URL=https://tasknet-api-8ynj.onrender.com/api npm run seed
```

Demo accounts (all use password `secret123`):

| Email | Username | Name |
| ----- | -------- | ---- |
| `demo@example.com` | `demo_user` | Demo User |
| `maya@example.com` | `maya_c` | Maya Chen |
| `arjun@example.com` | `arjun_p` | Arjun Patel |
| `alice@example.com` | `alice_w` | Alice Walker |
| `bob@example.com` | `bob_b` | Bob Builder |
| `sofia@example.com` | `sofia_r` | Sofia Reyes |

Seeded content: 5 posts (including one image post with an abstract gradient), 10 likes and
7 comments, enough to exercise search, likes, comments and the sorted views.

### Environment variables

**backend/.env**

| Variable | Required in production | Example / notes |
| -------- | ---------------------- | --------------- |
| `PORT` | no (Render sets it) | `5000` |
| `NODE_ENV` | recommended | `production` on Render |
| `MONGODB_URI` | yes | `mongodb+srv://user:pass@cluster.mongodb.net/tasknet_social?...` |
| `JWT_SECRET` | yes | long random string |
| `JWT_EXPIRES_IN` | no | `7d` |
| `CLIENT_URL` | yes | comma-separated allowed origins, e.g. `https://your-app.vercel.app` |

**frontend/.env**

| Variable | Notes |
| -------- | ----- |
| `VITE_API_URL` | Only needed if the API is not at `/api` on the same origin; production value must include `/api`, e.g. `https://your-service.onrender.com/api`. Local dev uses the Vite proxy and needs no value. |

## Deployment

### Database — MongoDB Atlas

1. Create a free cluster and a database user.
2. Add a network access rule (Render's outbound IPs or `0.0.0.0/0` for a demo).
3. Copy the SRV connection string with the database name, e.g. `.../tasknet_social`.

### Backend — Render

- Service type: Web Service; root directory `backend`.
- Build command: `npm install`; start command: `npm start`.
- Health check path: `/api/health`.
- Environment: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`,
  `CLIENT_URL=https://<vercel-app>.vercel.app`.
- Render provides `PORT` automatically.

### Frontend — Vercel

- Import the repository, set root directory to `frontend`.
- Framework preset: Vite (build `npm run build`, output `dist`). `vercel.json` rewrites all
  routes to `index.html` for client-side routing.
- Environment variable: `VITE_API_URL=https://<render-service>.onrender.com/api`.
- After deploying, add the Vercel URL to `CLIENT_URL` on Render and redeploy if needed.
- `https://*.vercel.app` origins are also accepted by the backend CORS config for preview
  deployments.

### Live environment

| Component | Platform | Configuration |
| --------- | -------- | ------------- |
| Frontend | Vercel | https://tasknet-social.vercel.app — project `tasknet-social`, root `frontend`, env `VITE_API_URL=https://tasknet-api-8ynj.onrender.com/api` |
| Backend | Render | https://tasknet-api-8ynj.onrender.com — service `tasknet-api`, root `backend`, region Singapore, free plan, health check `/api/health`, `CLIENT_URL=https://tasknet-social.vercel.app` |
| Database | MongoDB Atlas | Database `tasknet_social` on cluster `cluster0.yiomla1` |

Both Vercel and Render auto-deploy from `main`. The backend stores its environment secrets in
Render's environment settings (never in the repository).

## Deliberate scope

- Text + image posts, likes and comments only; editing/deleting posts, profiles/avatars,
  follow/notifications and password reset are out of scope.
- Images live in MongoDB as base64 (per project requirements), which keeps deployment simple but
  is less efficient than object storage; the client compression keeps documents small.
- Demo accounts exist only so reviewers can try the app quickly; do not reuse demo passwords for
  real accounts.
