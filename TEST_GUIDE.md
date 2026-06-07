# SmartFill Testing Guide

## Comprehensive Test Checklist After Fixes

All 5 critical fixes have been implemented:
1. ✅ Content script guard (prevents duplicate loads)
2. ✅ Robust setNativeValue (React, select, checkbox, radio, contenteditable)
3. ✅ Improved scanFields (Google Forms & Typeform heuristics)
4. ✅ Popup injection guard (tracks and avoids redundant injections)
5. ✅ Hardened SMART_FILL JSON parsing (extraction + strict retry)

---

## Pre-Test Setup

### 1. Extension Setup
- Reload the extension: **chrome://extensions → SmartFill → Reload**
- Ensure your Gemini API key is set:
  - Open popup → Click "Edit My Profile"
  - Paste your Gemini API key in the field
  - Fill in basic profile (Full Name, Email, College, Branch, CGPA, Skills)
  - Click "Save Profile"
- Verify storage: In DevTools console, run:
  ```js
  chrome.storage.local.get(null, console.log)
  ```
  - Should show: `userProfile`, `apiKey`, `formMemory`

### 2. Test Files
Two test HTML files have been created:
- **test-google-forms.html** — Static HTML form (Google Forms style)
- **test-typeform.html** — React-controlled form (Typeform style with React)

Save both files locally or serve them:
```bash
# Option A: Save locally and open in browser
# File menu → Open File → Select test-google-forms.html or test-typeform.html

# Option B: Serve locally
cd /path/to/Extention
python3 -m http.server 8000
# Then visit http://localhost:8000/test-google-forms.html
```

---

## Test Flow: Google Forms (test-google-forms.html)

### Step 1: Open the form in a new tab
- Open **test-google-forms.html** in a new browser tab
- Note the URL (should be `file://...` or `http://localhost:8000/...`)

### Step 2: Open DevTools and check content script
- Press **F12** to open DevTools → **Console** tab
- Look for the message:
  ```
  SmartFill content script loaded
  ```
  - ✅ If present (once): Content script injected correctly
  - ❌ If missing: Injection failed; check browser restrictions

### Step 3: Trigger the fill
- Open the extension popup (click extension icon in top-right)
- Click **"Fill This Form"** button
- Watch the page and console for logs

### Step 4: Check page console logs (expected output)
You should see logs like:
```
SmartFill scanned fields: [{id: "sf_0_abcd", label: "1. Full Name *", type: "input"}, ...]
SmartFill: requesting SMART_FILL for fields count=10
SmartFill: SMART_FILL response: {success: true, filledMap: {...}}
SmartFill: filling element sf_0_abcd label=1. Full Name * value=John Doe
SmartFill: filling element sf_1_efgh label=2. Email Address * value=john.doe@example.com
... (more fields)
```

### Step 5: Check background service worker logs
- Chrome://extensions → SmartFill → **Service worker** → **Inspect**
- Go to **Console** tab
- You should see:
  ```
  SMART_FILL: calling model; fields=10
  SMART_FILL: raw model output: {"sf_0_abcd":"John Doe","sf_1_efgh":"john@example.com",...}
  ```
  - If you see extraction/retry logs, the hardened parsing kicked in (good!)

### Step 6: Verify form filled
- Check that form fields visually show values (e.g., Full Name shows a name)
- In page console, run:
  ```js
  document.querySelectorAll('[data-smartfill-id]').forEach(el => 
    console.log(el.dataset.smartfillId, el.tagName, el.value || el.innerText || el.checked)
  )
  ```
  - Should show all fields have values (not empty strings)

### Step 7: Check memory saved
- In any console, run:
  ```js
  chrome.storage.local.get('formMemory', console.log)
  ```
  - Should show entries saved for subjective fields (textarea fields like "Tell us about yourself")

---

## Test Flow: Typeform (test-typeform.html)

### Step 1: Open the form
- Open **test-typeform.html** in a new tab
- This form uses **React-controlled inputs** (tests the robust setter!)

### Step 2: Check content script (same as above)
- F12 → Console
- Look for "SmartFill content script loaded"

### Step 3: Click "Fill This Form"
- Open extension popup
- Click **Fill This Form**

### Step 4: Verify React fields update
- This is critical: React inputs need the prototype setter to work
- Check page console for:
  ```
  SmartFill: filling element sf_X_yyyy label=... value=...
  ```
- Check that form UI visually updates (input shows text, select shows option)

### Step 5: Verify React internal state
- In page console, run:
  ```js
  // For text inputs
  document.querySelector('input[type="text"]').value

  // For selects
  document.querySelector('select').value

  // For textareas
  document.querySelector('textarea').value
  ```
  - All should show filled values, not empty

### Step 6: Check service worker logs (same as above)

---

## Troubleshooting: If Something Fails

### Issue: Content script not loaded
**Symptom**: "SmartFill content script loaded" not in page console

**Diagnosis**:
- Run in page console:
  ```js
  document.querySelectorAll('[data-smartfill-id]').length
  ```
  - If 0: content script didn't run

**Fixes**:
1. Ensure page is not `chrome://` or `file://` (unless you enabled file access)
2. Check if page is inside a cross-origin iframe
3. Reload extension and try again
4. If using `file://`, grant file access to extension:
   - chrome://extensions → SmartFill → Details → Allow access to file URLs

---

### Issue: Form doesn't fill
**Symptom**: Content script loaded, no fill happens

**Diagnosis**:
- Check background console (Service worker):
  ```
  SMART_FILL: calling model; fields=...
  SMART_FILL: raw model output: ...
  ```
- If logs are missing, background didn't receive the message

**Fixes**:
1. Ensure apiKey is set (check `chrome.storage.local`)
2. Verify userProfile exists in storage
3. Check for network errors in Service worker console
4. If model returns malformed JSON, you should see extraction/retry logs

---

### Issue: React form (Typeform test) shows values but page doesn't detect them
**Symptom**: Form visually has text, but `element.value` is empty in console

**Diagnosis**:
- React-controlled inputs aren't being updated properly

**Fix**:
- This means the robust setter didn't work as expected
- In page console, try manually setting:
  ```js
  const proto = Object.getPrototypeOf(document.querySelector('input[type="text"]'));
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  desc.set.call(document.querySelector('input[type="text"]'), 'Test Value');
  document.querySelector('input[type="text"]').dispatchEvent(new InputEvent('input', {bubbles:true}));
  document.querySelector('input[type="text"]').dispatchEvent(new Event('change', {bubbles:true}));
  ```
  - If this works, prototype setter is available; check background logs for errors

---

## Diagnostic Output to Collect

If something fails, please collect:

1. **Page console output** (right-click on page → Inspect → Console tab):
   ```
   All "SmartFill:" lines
   Any errors or warnings
   ```

2. **Background service worker console**:
   - chrome://extensions → SmartFill → Service worker → Inspect → Console
   ```
   All "SMART_FILL:" logs
   Any errors
   ```

3. **Storage state**:
   ```js
   chrome.storage.local.get(null, (data) => {
     console.log(JSON.stringify({
       hasApiKey: !!data.apiKey,
       userProfile: data.userProfile,
       formMemory: data.formMemory
     }, null, 2))
   })
   ```

4. **Form element HTML**:
   - In page console, right-click on an unfilled field → Inspect
   - Copy the outerHTML (shows structure)

5. **Error messages**:
   - Any alerts from the popup
   - Any console errors

---

## Success Criteria

✅ **Google Forms test successful if:**
- Content script loads (one message in console)
- Fields detected (scan logs show 10 fields)
- Background calls model (SMART_FILL logs)
- All fields visually filled with values
- Memory saved for textarea fields

✅ **Typeform test successful if:**
- Same as Google Forms
- Plus: React inputs properly update (prototype setter works)
- Visual updates match DOM values (element.value matches what you see)

✅ **Overall success:**
- Both tests pass
- No duplicate injections (content script loaded once per tab)
- Unknown fields trigger modal for manual polishing
- Memory persists across subsequent fills

---

## Next Steps After Tests

1. **If both tests pass**: ✨ Core functionality is working! Commit: "fix: google-forms and typeform compat (robust setter, scanning, JSON hardening)"
2. **If one test fails**: Share the diagnostics above, and I'll provide a targeted fix
3. **If memory doesn't save**: Check background logs for SAVE_MEMORY errors
4. **If modal doesn't appear**: Check that you have UNKNOWN fields; modal only appears for unmatchable fields

---

## Quick Reference: Test Files Location

```
C:\Users\dhruv\Desktop\Extention\
├── test-google-forms.html     ← Open this for Google Forms style test
├── test-typeform.html         ← Open this for React/Typeform style test
├── manifest.json
├── background.js              ✅ Hardened JSON parsing
├── content.js                 ✅ Guard + robust setter + improved scanning
├── popup/popup.js             ✅ Injection guard
└── ...
```

Good luck! 🎯
