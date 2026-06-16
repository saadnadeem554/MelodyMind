# MelodyMind

MelodyMind is a final year project that blends conversational AI, music recommendation, Spotify integration, voice interaction, and audio stem separation into one product. This repository is the public root workspace that contains both the FastAPI backend and the Expo React Native frontend.

## What The Project Does

- Recommends music from natural-language prompts such as moods, scenes, activities, or emotional states.
- Maintains persistent chat history with AI-generated responses and optional playlist generation.
- Supports image-assisted recommendation flows by analyzing uploaded images for mood and context.
- Offers a "Talk to DJ" voice experience with speech-to-text, LLM reasoning, text-to-speech, and Spotify playback support.
- Separates uploaded audio or video into drums, bass, vocals, and other stems using Demucs.
- Connects to Spotify for authentication, playlist export, playback control, and user listening-profile features.

## Repository Layout

```text
.
|-- MelodyMind-Backend/     FastAPI API, database models, AI services, migrations, scripts
|-- MelodyMind-Frontend/    Expo React Native mobile app
|-- .gitignore              Root-level ignore rules for public publishing
`-- README.md               This file
```

## High-Level Architecture

```text
Mobile App (Expo / React Native)
    |
    | REST + multipart uploads + bearer auth
    v
FastAPI Backend
    |
    |-- PostgreSQL / Supabase via SQLAlchemy + Alembic
    |-- Gemini / GROQ / Tavily / Nomic / Pinecone
    |-- Cloudinary for chat image storage
    |-- Spotify OAuth + playback APIs
    `-- Demucs + FFmpeg for stem separation
```

## Backend Overview

Location: `MelodyMind-Backend/`

### Core stack

- FastAPI for the HTTP API
- SQLAlchemy 2 async ORM for persistence
- Alembic for schema migrations
- Supabase/PostgreSQL as the primary database target
- JWT auth with refresh-token revocation
- Gemini as the primary LLM with GROQ fallback
- Nomic embeddings plus Pinecone vector search for semantic music retrieval
- Tavily for web search enrichment
- Cloudinary for image uploads
- Demucs for stem separation

### Main backend capabilities

- `app/routes/auth.py`
  Handles registration, login, refresh tokens, logout, Google OAuth callback flow, and Spotify-auth-based sign-in.
- `app/routes/chat.py`
  Provides chat CRUD, AI messaging, streaming responses, image upload, and image-plus-analysis flows.
- `app/routes/voice.py`
  Powers transcription, voice session lifecycle, DJ conversation turns, and synthesized audio responses.
- `app/routes/spotify.py`
  Covers Spotify connect/callback, token refresh, playlist export, playback controls, device queries, and user music profile endpoints.
- `app/routes/stem_separation.py`
  Accepts audio/video uploads, creates background jobs, exposes polling endpoints, and serves separated stems.
- `app/routes/search.py`
  Exposes semantic search over the music vector index.
- `app/routes/health.py`
  Provides health, readiness, and liveness checks for deployment.

### Backend package structure

```text
MelodyMind-Backend/
|-- app/
|   |-- agents/       Music and voice agent orchestration
|   |-- models/       SQLAlchemy models for users, chats, playlists, tokens
|   |-- prompts/      YAML prompt templates for text, image, and voice modes
|   |-- routes/       API endpoints
|   |-- schemas/      Pydantic request and response contracts
|   |-- services/     Integrations and domain logic
|   |-- utils/        Logging, encryption, dependencies, waveform helpers
|   |-- config.py     Environment-backed settings
|   |-- database.py   Async engine and session management
|   `-- main.py       FastAPI entrypoint
|-- alembic/          Database migrations
|-- scripts/          Utility scripts for API testing, DB inspection, Pinecone migration
|-- requirements.txt
|-- .env.example
`-- railway.json
```

### Data model

- `users`
  Stores local credentials, OAuth identifiers, and encrypted Spotify tokens.
- `chats`
  Stores user-owned conversation threads.
- `messages`
  Stores user and assistant turns, plus optional playlist and image metadata.
- `playlists`
  Stores generated playlists and exported Spotify IDs/URLs.
- `playlist_songs`
  Stores the song list and ranking metadata for each playlist.
- `refresh_tokens`
  Stores hashed refresh tokens so sessions can be revoked.

### AI and recommendation pipeline

1. The frontend sends a text, image, or voice request.
2. The backend builds context from chat history and in-memory conversation memory.
3. Optional web search adds current music context.
4. The LLM produces conversational output and can emit a structured playlist block.
5. Query optimization plus embeddings drive semantic retrieval against Pinecone.
6. Matching songs are saved as playlist records and returned to the client.

### Voice flow

1. Client starts a voice session.
2. Backend selects a voice persona and returns a greeting.
3. User audio is transcribed with GROQ Whisper.
4. `VoiceDJAgent` generates a short spoken response and optional song pick.
5. TTS synthesizes audio using Deepgram, GROQ, Google Cloud, ElevenLabs, or gTTS fallback.

### Stem separation flow

1. User uploads an audio or video file.
2. Backend creates a background job and validates size and format.
3. FFmpeg extracts audio from video when needed.
4. Demucs separates the track into four stems.
5. Waveform metadata and downloadable output files are generated for the frontend.

### Useful backend scripts

- `scripts/test_api.py`
  End-to-end endpoint smoke-test runner.
- `scripts/db_manager.py`
  Interactive database inspection and cleanup tool.
- `scripts/migrate_to_pinecone.py`
  One-time migration helper for precomputed embeddings and metadata.

## Frontend Overview

Location: `MelodyMind-Frontend/`

### Core stack

- Expo + React Native
- TypeScript
- React Navigation native stack
- Expo Secure Store for tokens
- Expo WebBrowser/Auth Session for OAuth handoffs
- Expo AV / Audio utilities for recording and playback

### Main frontend features

- Auth screens for email/password sign-in and Spotify-assisted onboarding
- Persistent authenticated session handling via `AuthContext`
- Chat experience with history, optimistic UI, thinking indicators, image upload, and Spotify export
- Voice DJ experience with animated visuals, audio recording, playback, and live state transitions
- Stem separation screen with upload, polling, playback, seeking, and sharing
- Spotify remote player component for in-app playback controls

### Frontend package structure

```text
MelodyMind-Frontend/
|-- src/
|   |-- components/   Reusable UI pieces such as players, alerts, waveform view
|   |-- contexts/     Auth and chat state management
|   |-- hooks/        Audio recording and related hooks
|   |-- screens/      Auth and main application screens
|   |-- services/     API client and feature-specific service wrappers
|   |-- types/        Shared TypeScript contracts
|   |-- constants/    Theme values
|   `-- data/         Legacy/mock data helpers
|-- docs/             Notes for waveform and frontend implementation work
|-- assets/
|-- App.tsx
|-- app.json
|-- package.json
`-- .env.example
```

### Frontend runtime flow

- `App.tsx` wires `AuthProvider`, `ChatProvider`, navigation, splash, and global alert handling.
- `src/services/api.ts` is the central HTTP client with token storage, refresh handling, multipart upload support, and automatic logout on failed refresh.
- `src/contexts/AuthContext.tsx` restores sessions from secure storage and exposes login/register/logout helpers.
- `src/contexts/ChatContext.tsx` manages chats, messages, optimistic updates, and simulated agent-thinking steps.
- Screen-level services call backend endpoints for auth, chat, voice, Spotify, and stems.

## Environment Configuration

### Backend

Copy `MelodyMind-Backend/.env.example` to `.env` and fill in the required values.

Important backend variables:

- `DATABASE_URL`
- `SECRET_KEY`
- `ENCRYPTION_KEY`
- `GEMINI_API_KEY`
- `GROQ_API_KEY`
- `PINECONE_API_KEY`
- `NOMIC_API_KEY`
- `SPOTIFY_CLIENT_ID`
- `SPOTIFY_CLIENT_SECRET`
- `SPOTIFY_REDIRECT_URI`
- Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TAVILY_API_KEY`, `CLOUDINARY_*`, `DEEPGRAM_API_KEY`

### Frontend

Copy `MelodyMind-Frontend/.env.example` to `.env` and set:

- `EXPO_PUBLIC_API_URL`
- `EXPO_PUBLIC_SPOTIFY_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_CLIENT_ID`
- `EXPO_PUBLIC_APP_SCHEME`



## Local Development

### 1. Start the backend

```bash
cd MelodyMind-Backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Start the frontend

```bash
cd MelodyMind-Frontend
npm install
npx expo start
```

### 3. OAuth notes for mobile testing

- If you use a physical device, point `EXPO_PUBLIC_API_URL` to a reachable backend URL, such as an ngrok tunnel.
- Keep the backend `SPOTIFY_REDIRECT_URI` aligned with the URL you register in the Spotify developer dashboard.
- Ensure the app scheme in `app.json` and `EXPO_PUBLIC_APP_SCHEME` stay consistent.

## API Surface Summary

Representative endpoint groups:

- `GET /api/health`, `GET /api/health/ready`, `GET /api/health/live`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `GET /api/auth/me`
- `GET /api/chats`, `GET /api/chats/{chat_id}`, `POST /api/chats/message`
- `POST /api/chats/{chat_id}/upload-image`
- `POST /api/chats/{chat_id}/upload-image-with-analysis`
- `GET /api/voice/capabilities`, `POST /api/voice/transcribe`
- `POST /api/voice/session/start`, `POST /api/voice/session/{session_id}/message`
- `GET /api/spotify/connect`, `GET /api/spotify/status`, `POST /api/spotify/export`
- `POST /api/stems/separate`, `GET /api/stems/status/{job_id}`, `GET /api/stems/download/{job_id}/{stem_type}`
- `POST /api/search`

## Security And Publish Readiness

I reviewed the workspace for publish-time issues and found these relevant items:

- No real `.env` files are present in the workspace root or app folders.
- Backend secrets are already represented as placeholders in `MelodyMind-Backend/.env.example`.
- Frontend hard-coded callback/tunnel values and Spotify client IDs were replaced with environment-based placeholders.
- A debug print in the backend Spotify auth route was removed.

Before publishing this root workspace publicly, also check the following manually:

- Remove or intentionally convert the nested `MelodyMind-Backend/.git` and `MelodyMind-Frontend/.git` directories. If you initialize a new Git repo at the root without doing this, Git may treat them as embedded repositories.
- Reconfirm that your deployed backend URL, OAuth redirect URIs, and developer-dashboard settings match the environment values you plan to share.
- Review any future screenshots, assets, or documentation you add for personal information or private infrastructure details.

## Known Operational Dependencies

- PostgreSQL / Supabase
- Pinecone
- Nomic
- Gemini and/or GROQ
- Spotify developer app
- Optional Cloudinary
- Optional Tavily
- FFmpeg available on PATH for video-to-audio extraction
- Sufficient CPU/GPU/RAM for Demucs-based stem separation

## Current State Of The Codebase

This repo is beyond mockup stage. The frontend and backend are integrated in several important areas:

- Auth tokens are persisted and refreshed.
- Chat history is stored server-side.
- Image upload and image-based recommendation flows are implemented.
- Voice transcription and DJ sessions are wired end-to-end.
- Spotify export and playback APIs are integrated.
- Stem separation is implemented with background-job polling.

There are still productization tasks you may want before a final public release, such as stronger automated test coverage, deployment guides per environment, and a root-level CI workflow.

## License

All rights reserved. This repository and its contents (including backend services, frontend applications, and architectural designs) were created as an academic final year project. Commercial use, reproduction, or distribution of any part of this codebase is strictly prohibited without prior written consent. For commercial inquiries, please contact the author at [saadnadeem.ai@gmail.com](mailto:saadnadeem.ai@gmail.com) 