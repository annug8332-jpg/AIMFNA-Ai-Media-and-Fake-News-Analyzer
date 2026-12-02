# AIMFNA – AI Media & Fake News Analyzer

Real-time multimodal misinformation & AI media analyzer for **Text, Images, and Videos**, powered by Gemini (`@google/genai`), Google Search Grounding, Google News RSS, Wikipedia, Firebase Authentication (Google Sign-In), and Cloud Firestore.

## Prerequisites
- **Node.js 18+** (Node 20 or 22 recommended)
- A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)

## Run Locally (Windows CMD / Terminal)
1. Open the extracted project folder in Command Prompt (`cmd`):
   ```cmd
   cd path\to\aimfna
   ```
2. Install dependencies:
   ```cmd
   npm install
   ```
3. Create your `.env` file from `.env.example`:
   ```cmd
   copy .env.example .env
   ```
   Open `.env` and set your Gemini API key:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```
   *(Optional: add `GOOGLE_FACTCHECK_API_KEY` or `GNEWS_API_KEY` if you want additional external news/fact-check feeds.)*
4. Start the local server:
   ```cmd
   npm run dev
   ```
5. Open **http://localhost:3000** in your browser.

## Push to GitHub
Make sure you have [Git](https://git-scm.com/) installed and an empty repository created on GitHub.

```cmd
git init
git add .
git commit -m "Initial commit: AIMFNA multimodal analyzer"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
git push -u origin main
```

`.gitignore` already excludes `node_modules/`, `dist/`, and `.env*` so your local secrets are never pushed to GitHub.
