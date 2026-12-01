# ResumeForge AI — Backend API

FastAPI + Pydantic + SQLite/PostgreSQL backend for **ResumeForge AI**: AI-powered ATS resume optimization, deterministic 100-point ATS scoring, and isolated LaTeX-to-PDF compilation.

## Features
- **JD Extraction Agent** (`POST /api/jd/analyze`) — Extracts and categorizes Mandatory, Important, Preferred, and Optional requirements.
- **Resume Parser** (`POST /api/resume/parse`, `POST /api/resume/upload`) — Parses `.tex`, `.pdf`, and `.txt` while preserving LaTeX preamble, custom commands, margins, and layout.
- **Gap Analysis Engine** (`POST /api/resume/gap-analysis`) — Compares JD requirements vs. actual resume evidence without fabricating skills.
- **Controlled AI Optimizer** (`POST /api/resume/optimize`) — Rewrites summary & bullets factually with bounded `Optimize → Validate → Review → Revise → Revalidate` loop.
- **Independent Deterministic ATS Scorer** (`POST /api/ats/evaluate`) — Dual scores (`JD Alignment Score` + `ATS Parsing Compatibility Score`) across 6 weighted categories (30/25/15/15/10/5).
- **Isolated LaTeX-to-PDF Compiler** (`POST /api/latex/compile`) — Validates syntax & blocks shell escape (`\write18`), compiles via `xelatex` (`-no-shell-escape`) in Docker or ReportLab fallback locally, and validates extracted PDF text.

## Local Development

```bash
cd resumeforge-backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # Add OPENAI_API_KEY if desired (works deterministically without it too)
uvicorn app.main:app --reload --port 8000
```

Swagger API documentation is available at `http://localhost:8000/docs`.

## Run Tests

```bash
cd resumeforge-backend
.venv/bin/pytest -v
```

## Docker Deployment (with Full TeX Live XeLaTeX)

From the repository root:
```bash
docker compose up --build
```
