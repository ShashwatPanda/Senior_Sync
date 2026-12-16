# SeniorSync — AI-Powered Senior Accessibility & Care Platform

SeniorSync helps older adults and their caregivers bridge the digital and healthcare gap with WCAG AAA accessibility, a Gen Z & Tech Decoder, AI Prescription Scanner & Pillbox, AI Health Assistant, Sign Language Directory, and a Real-Time Caregiver Portal.

## Quick Start

1. **Configure environment (optional for offline mode, required for live Gemini AI):**
   ```bash
   copy .env.example .env
   ```
   Edit `.env` and add your `GEMINI_API_KEY` if you want live Gemini Vision OCR and AI chat. Without a key, SeniorSync automatically uses its built-in clinical knowledge base and safe fallback schedule.

2. **Install dependencies:**
   ```bash
   pip install -r backend/requirements.txt
   cd frontend && npm install
   ```

3. **Run the application:**
   - Windows one-click launcher: run `start_seniorsync.bat`
   - Or manually:
     - Backend: `cd backend && python server.py` (http://127.0.0.1:8000)
     - Frontend: `cd frontend && npm run dev` (http://localhost:3000)

## Security Features

- **Salted PBKDF2-HMAC-SHA256** password hashing (260,000 iterations) with automatic upgrade of legacy hashes on login.
- **Signed HMAC-SHA256 Bearer Tokens** enforced across protected endpoints with role-based and caregiver-pairing authorization checks.
- **No hardcoded API keys** — loaded from environment variables / `.env`.
- **Strict CORS allowlist**, path traversal protection on `/media/`, image upload validation (type & 10 MB size cap), auth rate limiting, and security response headers.
