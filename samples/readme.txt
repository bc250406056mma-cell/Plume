Plume AI Assistant - Documentation
===================================

Version: 1.0.0
Last Updated: September 20, 2026

Overview
--------
Plume is a modern AI coding assistant that runs locally on your machine.
It supports multiple AI providers and remembers your preferences.

Features
--------
1. Multi-Provider Support
   - Groq (free tier)
   - Gemini (free tier)
   - OpenRouter
   - Ollama (local models)

2. Memory System
   - Remembers user preferences
   - Stores conversation context
   - Tracks project details

3. File Support
   - Images (PNG, JPG, GIF)
   - Documents (PDF, DOCX)
   - Spreadsheets (XLSX, CSV)
   - Code files (any language)

4. Code Features
   - Syntax highlighting
   - Error detection
   - Auto-formatting

Getting Started
---------------
1. Install dependencies: npm install
2. Configure API keys in backend/.env
3. Start backend: cd backend && npm run dev
4. Start frontend: cd frontend && npm run dev
5. Open http://localhost:5173

Configuration
-------------
Backend runs on port 3001
Frontend runs on port 5173

Set your API keys in backend/.env:
- GROQ_API_KEY
- GEMINI_API_KEY
- OPENROUTER_API_KEY
- VENICE_API_KEY
- VENICE_BASE_URL

Support
-------
For issues, contact support@plume.ai
