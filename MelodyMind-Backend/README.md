# MelodyMind Backend

AI-powered music recommendation backend with emotional understanding. Built with FastAPI, SQLAlchemy 2.0, and integrated with Supabase PostgreSQL.

## Features

- **Emotional Music Recommendations**: Uses trained embeddings to match user mood/context to appropriate music
- **Voice Mode**: Conversational DJ experience with speech-to-text and text-to-speech
- **Spotify Integration**: Export generated playlists directly to Spotify
- **LangChain Agent**: Multi-turn conversations with memory using Gemini/GROQ
- **Pinecone Vector Search**: Fast similarity search across music embeddings

## Tech Stack

- **Framework**: FastAPI with async support
- **Database**: Supabase PostgreSQL via SQLAlchemy 2.0 async
- **Vector Store**: Pinecone
- **LLMs**: Google Gemini (primary), GROQ (fallback)
- **Embeddings**: Nomic text embeddings (768-dim)
- **Speech**: GROQ Whisper (STT), PlayAI/Google TTS


## Setup

### Prerequisites

- Python 3.11+
- Supabase account with PostgreSQL database
- API keys for: Pinecone, Gemini, GROQ, Spotify, Nomic

### Installation

1. Clone the repository and navigate to backend:
   ```bash
   cd MelodyMind-Backend
   ```

2. Create virtual environment:
   ```bash
   python -m venv venv
   source venv/bin/activate  # Linux/Mac
   .\venv\Scripts\activate   # Windows
   ```

3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Copy environment template and fill in values:
   ```bash
   cp .env.example .env
   # Edit .env with your credentials
   ```

5. Run database migrations:
   ```bash
   alembic upgrade head
   ```

6. Start the development server:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

### Environment Variables

See `.env.example` for all required environment variables. Key configurations:

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Supabase PostgreSQL connection string |
| `SECRET_KEY` | JWT signing secret |
| `PINECONE_API_KEY` | Pinecone vector database API key |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GROQ_API_KEY` | GROQ API key for Whisper and fallback LLM |
| `SPOTIFY_CLIENT_ID` | Spotify OAuth client ID |
| `NOMIC_API_KEY` | Nomic embeddings API key |

## API Endpoints

### Health
- `GET /api/health` - Basic health check
- `GET /api/health/ready` - Readiness check (includes DB)
- `GET /api/health/live` - Liveness probe

### Authentication 
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/google` - Google OAuth
- `POST /api/auth/refresh` - Refresh access token

### Chat 
- `GET /api/chats` - List user's chats
- `POST /api/chats` - Create new chat
- `GET /api/chats/{id}` - Get chat with messages
- `POST /api/chats/{id}/message` - Send message

### Voice 
- `POST /api/voice/session/start` - Start voice session
- `POST /api/voice/session/{id}/message` - Send voice message
- `POST /api/voice/session/{id}/end` - End session

### Spotify 
- `GET /api/spotify/connect` - Get OAuth URL
- `GET /api/spotify/callback` - OAuth callback
- `POST /api/spotify/export` - Export playlist


