# El Niño Guard AI

El Niño Guard AI translates Pacific Ocean ENSO signals (NOAA Niño 3.4) into district-level agricultural drought probabilities and actionable crop plans for Indian farmers, demonstrated with Maharashtra and Nagpur.
Every forecast pairs probability estimates with clear confidence labels (such as *"about 70% chance of below-normal rain, medium confidence"*), combining historical state impacts, Lead-Time Planning, crop switching, and IMD/ICAR/KVK advisories.
An interactive 3D Jarvis climate advisor guides farmers in **English, हिन्दी (Hindi), and मराठी (Marathi)**—navigating dashboard views automatically, answering via Google Gemini or local Nagpur fallbacks, and speaking with neural voices.

---

## Features

- **Pacific Ocean ENSO Analysis**: NOAA Niño 3.4 historical timeline (`1950–2026`) color-coded across El Niño, La Niña, and neutral phases with live current-phase probability.
- **State Ranking & Rain/Temp Outlook**: Compares states' rainfall departures and heat anomalies against each state's own historical normal, plus Scikit-learn model validation baselines.
- **Interactive India & Maharashtra Drought Maps**: D3-geo state and district boundaries with layer toggles for **rainfall, soil moisture, groundwater, reservoir storage, heat, and combined risk** (highlighting Nagpur).
- **Lead-Time Planner & Crop Switch Simulator**: Month-by-month sowing/irrigation actions alongside water-saving Cotton-to-Soybean (`JS-9305`) + Pigeon Pea comparisons.
- **Government Advisory, Expert Discussion Room & Farmer Summary**: Combines IMD/ICAR/KVK guidance, a human-approved scientist thread, combined Farmer Summary, and multilingual WhatsApp/SMS Alert Bot previews.
- **Interactive 3D Voice Assistant (Jarvis)**: `skinview3d` 3D character walking across visible dashboard margins, opening matching charts/map layers automatically, supporting continuous hands-free voice (`Web Speech API`), synchronized karaoke text reveal, and streamed Gemini + `edge-tts` speech in English, Hindi, and Marathi.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `d3-geo`, Leaflet, Recharts, `lucide-react`, `skinview3d`
- **Backend**: Python 3.10+, FastAPI, Uvicorn, `google-genai` (`gemini-3.5-flash-lite`), `edge-tts`, `aiohttp`, `python-dotenv`
- **Speech & Audio**: Web Speech API (`en-IN`, `hi-IN`, `mr-IN`) for hands-free voice recognition + Microsoft neural `edge-tts` (`en-IN-PrabhatNeural`, `hi-IN-MadhurNeural`, `mr-IN-ManoharNeural`) with Web Audio / dual-element FIFO queue

---

## Data Sources

- **NOAA** — Oceanic Niño Index (Niño 3.4 SST anomalies)
- **IMD** — India Meteorological Department rainfall & temperature normals
- **NASA POWER** — Agro-climatology solar, soil, and heat indicators
- **CGWB** — Central Ground Water Board groundwater stress indices
- **CWC** — Central Water Commission reservoir storage monitoring (e.g., Totladoh)
- **ICAR / KVK** — Indian Council of Agricultural Research & Krishi Vigyan Kendra Nagpur crop advisories

---

## Setup Instructions

### 1. Clone the Repository
```bash
git clone https://github.com/mitanshmandpe19-hub/ellino-ai.git
cd ellino-ai
```

### 2. Frontend Setup (React + Vite)
```bash
npm install
```

### 3. Backend Setup (FastAPI + Python 3.10+)
Create a virtual environment inside `backend/` and install dependencies:

**Windows (PowerShell):**
```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

### 4. Configure `GEMINI_API_KEY` in `.env`
Copy `.env.example` to `.env` in the project root (never commit `.env`—it is ignored by Git):

```bash
cp .env.example .env
```

Edit `.env` and add your Google Gemini API key (read strictly server-side by FastAPI, never exposed in React):

```env
GEMINI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

*(If `GEMINI_API_KEY` is left empty, Jarvis automatically uses built-in pre-written Nagpur fallback briefings.)*

---

## Running Both Servers

1. **Start the FastAPI backend** (port `8000`):
   ```powershell
   .\backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
2. **Start the Vite React frontend** (port `5173`, proxies `/api/*` to `http://127.0.0.1:8000`):
   ```bash
   npm run dev
   ```
3. Open **http://127.0.0.1:5173/** in Google Chrome or Microsoft Edge for full hands-free Web Speech recognition and 3D Jarvis voice guidance.

---

## Credits

- **[skinview3d](https://github.com/bs-community/skinview3d)** (MIT License) — 3D Minecraft player rendering (`PlayerObject`) used for the interactive Jarvis overlay.
- **[project-god](https://github.com/aykhanium/project-god)** (MIT License) — Procedural idle, walking, sitting, and sleeping animation state machine reference.
- **[edge-tts](https://github.com/rany2/edge-tts)** — Neural text-to-speech synthesis for natural English, Hindi, and Marathi voices.
- Licensed under the [MIT License](LICENSE).
