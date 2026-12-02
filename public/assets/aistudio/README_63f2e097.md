# AIMFNA – AI Media & Fake News Analyzer (text analysis)

## Run locally
1. Install Node 18+
2. cd backend && npm install
3. cp .env.example .env   (fill in GOOGLE_CLIENT_ID, GNEWS_API_KEY, JWT_SECRET. GOOGLE_FACTCHECK_API_KEY and GEMINI_API_KEY are optional)
4. npm start  ->  open http://localhost:3000

The Express server also serves the frontend, so one command runs everything.
Check http://localhost:3000/api/health to see which keys are detected.

## Google login setup
Google Cloud Console > APIs & Services > Credentials > Create OAuth client ID (Web application).
Authorized JavaScript origins: http://localhost:3000 and your deployed URL (e.g. https://your-app.onrender.com).
No redirect URI or client secret is needed for this flow.

## Deploy (free)
Render / Railway: root = backend, build = npm install, start = npm start, add env vars, set NODE_ENV=production.
If you keep the frontend on Base44, set FRONTEND_ORIGIN on the backend and add
<script>window.API_BASE="https://your-backend-url"</script> before the main script in index.html.
Also add the Base44 URL to the OAuth "Authorized JavaScript origins".

## Status
- Text analysis: live (works with no AI key; GEMINI_API_KEY is optional and only makes it smarter).
- Image and video analysis: coming soon. The tabs show a notice, and the routes POST /api/analyze/image|video are reserved (return 501).

## Scoring rule: 60% headline match
If 60% or more of a live news headline's key words (from GNews) appear in the user's text, the result is Reliable
(score at least 70). A fact-checker 'false' rating still overrides this. Works with no key (Google News RSS); GNEWS_API_KEY adds a second source.
Every result includes a 'How was this score calculated?' dropdown showing each step.

## Scoring (4 factors, 100 points)
Evidence support 35 + Source reliability 25 + Context and consistency 20 + Media and claim quality 20.
Overrides: a fact-checker 'false' rating caps the score at 35; a 60%+ headline match raises it to at least 70; final score is kept within 5-95.
Each result shows this table with the reason for every factor.

## History
Every check is saved to the signed-in user's history (first 140 characters of the text + the result).
Users can delete one check (trash icon, click twice to confirm) or clear everything.
API: DELETE /api/history/:id and DELETE /api/history (both only touch the signed-in user's own records).

## Evidence sources (all optional, none needs a key except GNews and Fact Check)
- Google News RSS: no key. Searches headlines, including older stories. Turn off with GOOGLE_NEWS_RSS=off. Region via NEWS_REGION (default IN).
- Wikipedia: no key. A matching article counts as reference evidence (+15 Evidence, +3 Source).
- GNews: GNEWS_API_KEY (free, mostly recent news).
- Google Fact Check Tools: GOOGLE_FACTCHECK_API_KEY (free).
Google News RSS is an unofficial feed and can change or rate-limit; the app keeps working without it.
The 60% headline rule is skipped for chain-forward, scam and miracle-cure wording.
