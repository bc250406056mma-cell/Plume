# Plume AI Assistant

> Memory-aware, multi-provider AI coding assistant

## Features

### Multi-Provider Support
- **Groq** - Free tier with Llama 4 Scout
- **Gemini** - Free tier with Gemini 2.5 Flash
- **OpenRouter** - Multiple free models
- **Ollama** - Local model support

### Memory System
Plume remembers:
- User names and relationships
- Coding preferences
- Project context
- Custom instructions

### Document Support
| Format | Extension | View |
|--------|-----------|------|
| Excel | .xlsx, .xls | Table |
| CSV | .csv | Table |
| JSON | .json | Formatted |
| Text | .txt, .md | Plain |
| Code | .ts, .js, .py | Syntax |

## Quick Start

```bash
# Install dependencies
npm install

# Configure API keys
cp apps/plume/backend/.env.example apps/plume/backend/.env
# Edit .env with your keys

# Start development
npm run dev
```

## Architecture

```
plume/
├── apps/plume/
│   ├── frontend/      # React + Vite + Tauri
│   ├── backend/       # Express + TypeScript
│   ├── cli/           # Rust command-line client
│   ├── agents/        # Agent definitions
│   └── prompts/       # Skill and prompt resources
├── projects/heretic/  # Independent Python project
└── samples/           # Example files
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/health | Health check |
| GET | /api/providers/available | List providers |
| POST | /api/chat | Send message |
| GET | /api/catalog/search | Search models |

## Configuration

### Backend (.env)
```env
GROQ_API_KEY=your_key
GEMINI_API_KEY=your_key
OPENROUTER_API_KEY=your_key
VENICE_API_KEY=your_key
VENICE_BASE_URL=https://api.venice.ai/api/v1
```

### Frontend (localStorage)
- `plume-model` - Selected model
- `plume-engines` - Enabled providers
- `plume-theme` - UI theme

## Development

```bash
# Backend
npm run dev:backend

# Frontend
npm run dev:frontend
```

## License

MIT © 2026 Saad
