# SmartFill Backend Setup Guide

## Overview
The SmartFill backend is a secure Node.js server that acts as a proxy between the extension and the Gemini API. Your API key is stored on the server side, never exposed to the browser extension.

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 14+ installed
- A Gemini API key (get one at https://aistudio.google.com/app/apikey)

### Step 1: Install Dependencies
```bash
cd backend
npm install
```

### Step 2: Configure API Key
1. Copy the example env file:
```bash
cp .env.example .env
```
2. Edit `.env` and add your Gemini API key:
```
GEMINI_API_KEY=your_actual_gemini_api_key_here
PORT=3000
```

### Step 3: Start the Backend
```bash
npm start
```
Expected output:
```
SmartFill backend running on port 3000
Health check: GET http://localhost:3000/health
Gemini proxy: POST http://localhost:3000/api/gemini/generate
```

### Step 4: Test the Backend
```bash
curl http://localhost:3000/health
```
Expected response: `{"status":"ok","message":"SmartFill backend is running"}`

### Step 5: Configure Extension
1. Open SmartFill popup (extension icon) → Click **"Backend Settings"** (bottom)
2. Enter: `http://localhost:3000`
3. Click **"Save"**
4. You should see "✅ Connected!"

---

## Deploying to Production

### Option A: Deploy to Replit (Free, 5 min setup)

1. Go to https://replit.com and create a new Node.js repl
2. Upload or copy all files from the `backend/` folder to your repl
3. Go to **Secrets** (🔑) tab and add:
   - Key: `GEMINI_API_KEY` → Value: your Gemini API key
4. Click **"Run"**
5. Copy the URL (e.g., `https://smartfill-backend.yourname.repl.co`)
6. Paste this URL in the extension's Backend Settings

### Option B: Deploy to Render (Free tier)

1. Push backend folder to GitHub
2. Go to https://render.com → New Web Service
3. Connect your GitHub repo
4. Settings:
   - Build Command: `npm install`
   - Start Command: `npm start`
5. Add Environment Variable:
   - `GEMINI_API_KEY` = your Gemini API key
6. Deploy
7. Use the URL as Backend URL in extension

### Option C: Deploy to Railway

1. Push backend folder to GitHub
2. Go to https://railway.app → New Project
3. Connect GitHub repo
4. Add environment variable `GEMINI_API_KEY`
5. Deploy
6. Use the URL as Backend URL

---

## Security Notes

- ✅ API key stored on server, never in extension
- ✅ Extension only knows the backend URL
- ✅ Backend can be secured with HTTPS
- ✅ Key not committed to git (.env in .gitignore)

---

## Troubleshooting

### Backend won't start
- Check Node.js version (`node --version` → should be 14+)
- Check `.env` file exists and has correct API key
- Port 3000 might be in use: change `PORT` in .env

### Extension can't connect
- Make sure backend is running (`npm start`)
- Check the URL in extension settings (no trailing slash)
- Test with curl: `curl http://localhost:3000/health`
- If using HTTPS on Replit/Render, use `https://` in URL

### Gemini API errors
- Check backend logs for error messages
- Verify API key in .env is valid
- Check Google Cloud Console for API rate limits

### Getting 404 on backend
- Make sure you've set the backend URL correctly
- Try: `curl http://localhost:3000/api/gemini/generate -X POST -H "Content-Type: application/json" -d '{"prompt":"Say hi"}'`

---

## File Structure

```
backend/
├── server.js          # Main server code
├── package.json       # Dependencies
├── .env.example       # Example environment config
└── README.md          # This file
```

---

## Quick Commands Reference

```bash
# Install
cd backend && npm install

# Start
npm start

# Test health
curl http://localhost:3000/health

# Test Gemini proxy
curl -X POST http://localhost:3000/api/gemini/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Say hello","maxOutputTokens":50}'
```
