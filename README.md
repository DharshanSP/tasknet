# TaskNet Social

A mini social post application: create an account, share text and/or image posts, browse a public
feed, like posts, and comment on them.

Inspired by the Social page of the TaskPlanet app (dark, mobile-first feed UI) and built with
**React + Vite + plain CSS** on the frontend and **Node.js + Express + MongoDB** on the backend.

## Live links

- Frontend: _pending deployment (Vercel)_
- Backend API: _pending deployment (Render)_
- Repository: https://github.com/DharshanSP/tasknet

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
│  ├─ scripts/smoke.mjs             # End-to-end API smoke test (31 checks, in-memory DB)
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
npm run smoke        # 31 checks: auth, feed, posts, likes, comments, sorting, search, pagination
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173 (proxies /api to http://localhost:5000)
```

Other scripts: `npm run lint`, `npm run build`, `npm run preview`.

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

## Deliberate scope

- Text + image posts, likes and comments only; editing/deleting posts, profiles/avatars,
  follow/notifications and password reset are out of scope.
- Images live in MongoDB as base64 (per project requirements), which keeps deployment simple but
  is less efficient than object storage; the client compression keeps documents small.
