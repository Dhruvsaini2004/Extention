# SmartFill Gemini API Setup & Troubleshooting

## Issue: "Fill failed: SyntaxError: Failed to execute 'json' on 'Response': Unexpected end of JSON input"

This error means the Gemini API is not responding correctly. This usually indicates:
1. **Invalid or expired API key**
2. **Wrong API endpoint**
3. **Network/connectivity issue**

---

## Step 1: Verify Your Gemini API Key

### Option A: Use the Diagnostic Tool (Recommended)
1. Open **test-gemini-api.html** in your browser
2. Paste your Gemini API key in the text field
3. Click **"Test API Connection"**
4. Watch the results:
   - ✅ **Success**: "✅ API is working correctly!" → Key is valid, proceed to Step 2
   - ❌ **Error 401**: "Unauthorized: API key is invalid or expired" → Get a new key
   - ❌ **Error 403**: "Forbidden: API key does not have permission" → Check API permissions
   - ❌ **Error 429**: "Rate limited" → Wait a bit and try again
   - ❌ **Other error**: Note the error code and search Gemini API docs

### Option B: Manual Testing (curl)
```bash
# Replace YOUR_API_KEY with your actual key
curl -X POST "https://generativelanguage.googleapis.com/v1/models/gemini-pro:generateContent?key=YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "contents": [
      {
        "parts": [
          { "text": "Say hello" }
        ]
      }
    ],
    "generationConfig": {
      "maxOutputTokens": 50
    }
  }'
```

Expected response should contain:
```json
{
  "candidates": [
    {
      "content": {
        "parts": [
          { "text": "Hello! How can I help you today?" }
        ]
      }
    }
  ]
}
```

---

## Step 2: Get or Create a Gemini API Key

If your key isn't working, get a new one:

1. Go to **https://aistudio.google.com/app/apikey**
2. Click **"Create API key"** (blue button)
3. Select your project (or create a new one)
4. Copy the generated API key
5. ⚠️ **IMPORTANT**: Never commit this key to version control or share it publicly

---

## Step 3: Add Key to SmartFill

1. Open the SmartFill popup (extension icon in top-right)
2. Click **"Edit My Profile"**
3. Scroll down to **"API Key"** field
4. Paste your Gemini API key
5. Fill in your profile details (Full Name, Email, College, etc.)
6. Click **"Save Profile"**
7. Verify in DevTools console:
   ```js
   chrome.storage.local.get(null, console.log)
   ```
   Should show `apiKey: "your_key_here"`

---

## Step 4: Test SmartFill Again

1. Reload extension: **chrome://extensions → SmartFill → Reload**
2. Open **test-google-forms.html** or **test-typeform.html**
3. Click popup → **Fill This Form**
4. Check for:
   - ✅ No "Fill failed" alert
   - ✅ Form fields populate with values
   - ✅ Page console shows "SmartFill: filling element..." logs

---

## Diagnostics: If Still Failing

1. **Open DevTools** (F12) on the form page
2. Go to **Console** tab
3. Look for any "SmartFill" logs
4. **Also open background service worker console**:
   - chrome://extensions → SmartFill → **Service worker** → **Inspect**
   - Go to **Console** tab
5. Look for "SMART_FILL:" logs or errors
6. **If you see error logs, copy them and paste here** along with:
   - The error message
   - The test form you were using (Google Forms or Typeform)
   - Your API key status (valid/expired/unknown)

---

## Common Errors & Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `401 Unauthorized` | API key invalid/expired | Get a new key from https://aistudio.google.com/app/apikey |
| `403 Forbidden` | API not enabled or no quota | Check Google Cloud Console permissions |
| `429 Too Many Requests` | Rate limited | Wait 60 seconds and try again |
| `Unexpected end of JSON input` | Empty response | Usually means 401/403 error. Check key validity |
| `Network error` | Connection failed | Check internet, try from different network |
| `Request blocked` | CORS/firewall | Check browser console for CORS error; may need to disable VPN |

---

## Quick Checklist

- [ ] Test API key with test-gemini-api.html → passes
- [ ] Gemini API key added to SmartFill profile
- [ ] Profile includes Full Name, Email, College, Branch, CGPA, Skills
- [ ] Extension reloaded after adding key
- [ ] Tried on test-google-forms.html
- [ ] Checked background service worker logs for "SMART_FILL:" messages
- [ ] No "Fill failed" alerts appearing

If all checks pass, SmartFill should work! 🎉

If not, share:
1. The exact error message from the alert
2. Background service worker console logs (copy full "SMART_FILL:" section)
3. Page console "SmartFill" logs
