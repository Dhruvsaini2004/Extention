// SmartFill Backend Proxy for Gemini API
// Secure backend that handles Gemini API calls
// API key stored on server, never exposed to frontend

import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Models to try in order (most reliable first)
const GEMINI_MODELS = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-1.0-pro',
  'gemini-pro'
];

const API_VERSIONS = ['v1', 'v1beta'];

if (!GEMINI_API_KEY) {
  console.error('ERROR: GEMINI_API_KEY environment variable not set');
  console.error('Create a .env file with: GEMINI_API_KEY=your_key_here');
  process.exit(1);
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'SmartFill backend is running' });
});

// List available models (tests which models actually work)
app.get('/api/gemini/models', async (req, res) => {
  const results = [];
  for (const version of API_VERSIONS) {
    for (const model of GEMINI_MODELS) {
      const url = `https://generativelanguage.googleapis.com/${version}/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'test' }] }],
            generationConfig: { maxOutputTokens: 5 }
          })
        });
        const data = await response.json();
        results.push({
          version,
          model,
          status: response.status,
          works: response.ok,
          error: data?.error?.message || null
        });
      } catch (err) {
        results.push({ version, model, status: 0, works: false, error: err.message });
      }
    }
  }
  res.json({ results });
});

// Main Gemini API proxy endpoint with auto-fallback and quota handling
app.post('/api/gemini/generate', async (req, res) => {
  try {
    const { prompt, maxOutputTokens = 512 } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Missing prompt in request body' });
    }

    // Track last error for reporting
    let lastError = null;
    let quotaWaitTime = 0;

    // Try each model and API version combination
    for (const version of API_VERSIONS) {
      for (const model of GEMINI_MODELS) {
        const url = `https://generativelanguage.googleapis.com/${version}/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

        console.log(`[Gemini] Trying ${version}/models/${model}...`);

        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                maxOutputTokens,
                temperature: 0.7,
                topP: 0.95,
                topK: 40
              }
            })
          });

          const data = await response.json();

          if (response.ok) {
            console.log(`[Gemini] Success with ${version}/models/${model}`);
            return res.json(data);
          }

          // Handle quota exceeded - store retry time
          if (response.status === 429) {
            const retryMatch = data?.error?.message?.match(/retry in (\d+(?:\.\d+)?)s/i);
            if (retryMatch) {
              quotaWaitTime = Math.max(quotaWaitTime, parseFloat(retryMatch[1]));
            }
            lastError = { status: 429, message: `Rate limited. Retry in ${Math.ceil(quotaWaitTime)}s.`, model, version };
            console.log(`[Gemini] ${version}/models/${model} rate limited, retry in ${quotaWaitTime}s`);
            // Don't break - try other models first
            continue;
          }

          // Store error but continue trying other models
          lastError = { status: response.status, message: data?.error?.message || 'Unknown error', model, version };
          console.log(`[Gemini] ${version}/models/${model} failed: ${response.status} - ${data?.error?.message?.slice(0,100)}`);
        } catch (fetchErr) {
          lastError = { status: 0, message: fetchErr.message, model, version };
          console.log(`[Gemini] ${version}/models/${model} network error: ${fetchErr.message}`);
        }
      }
    }

    // If quota exceeded, suggest waiting
    if (lastError?.status === 429) {
      const waitMsg = quotaWaitTime > 0 ? `Please wait ${Math.ceil(quotaWaitTime)} seconds and try again.` : 'Rate limit exceeded. Please wait a moment and try again.';
      return res.status(429).json({
        error: `Gemini API rate limit exceeded. ${waitMsg}`,
        lastAttempt: lastError,
        retryAfter: Math.ceil(quotaWaitTime)
      });
    }

    // All models failed
    console.error('[Gemini] All models failed. Last error:', lastError);
    return res.status(500).json({
      error: `Gemini API error: No compatible model found. Your API key may not have access to any available model. Get a new key at https://aistudio.google.com/app/apikey`,
      lastAttempt: lastError
    });
  } catch (err) {
    console.error('[Server Error]:', err.message);
    res.status(500).json({
      error: 'Backend server error',
      message: err.message
    });
  }
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`SmartFill backend running on port ${PORT}`);
  console.log(`Health check: GET http://localhost:${PORT}/health`);
  console.log(`Models test: GET http://localhost:${PORT}/api/gemini/models`);
  console.log(`Gemini proxy: POST http://localhost:${PORT}/api/gemini/generate`);
});
