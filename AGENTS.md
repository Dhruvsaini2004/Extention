AGENTS — high-signal notes (SmartFill extension)

Scope
- Chrome Extension (Manifest V3) that auto-fills forms from a stored profile and a Claude (Anthropic) assistant. The canonical design doc is formfill_agent_prompt.md — read it.

Quick start (what to open first)
- Open manifest.json first (permissions, host_permissions, background worker, content_scripts).
- Then inspect background.js (MV3 service worker) and content.js (page detection + filling).

Expected file responsibilities (names the codebase uses)
- manifest.json — MV3 wiring: service worker, content scripts, permissions.
- background.js — service worker: MATCH_FIELDS, POLISH_ANSWER, Claude API calls, reads apiKey from chrome.storage.local at call time.
- content.js — scans page, extracts labels, sends MATCH_FIELDS, fills known fields, launches ask modal for UNKNOWN fields.
- profile/* — profile + apiKey UI (writes userProfile and apiKey to chrome.storage.local).
- ask/* — injected in-page modal for collecting rough answers (do not open separate windows/tabs).
- popup/* — extension popup UI and Fill button.
- utils/storage.js — profile and formMemory helpers; implements findInMemory & saveToMemory.

Storage keys (exact)
- userProfile
- apiKey
- formMemory

How to load & test locally
1. chrome://extensions → Developer mode → Load unpacked → select repo folder.
2. Open a test form (Google Forms or Typeform recommended) and click the extension popup → "Fill This Form".
3. After code edits: reload extension on chrome://extensions (click Reload) or call chrome.runtime.reload() from the service worker console.

Debugging shortcuts
- Page console (DevTools) shows content script logs.
- Background/service worker logs: chrome://extensions → Service worker → Inspect.
- Inspect storage: run in console: chrome.storage.local.get(null, console.log).
- Seed test data example:
  chrome.storage.local.set({ apiKey: 'API_KEY', userProfile: { fullName: 'X', email: 'x@x' }, formMemory: [] })

Simulate MATCH_FIELDS (quick test)
  chrome.runtime.sendMessage({ action: 'MATCH_FIELDS', fields: [{ elementId: 'f1', label: 'Full Name', type: 'text' }] }, r => console.log(r))

Non-obvious, easily-missed pitfalls
- React-controlled inputs: setting element.value alone won't update React. Use the native setter + dispatch an input event:
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  nativeSetter.call(el, 'value');
  el.dispatchEvent(new Event('input', { bubbles: true }));
- MV3 service worker lifecycle: workers sleep/terminate quickly. Use event.waitUntil for async work where applicable and always re-read apiKey from chrome.storage.local right before API calls (don't cache in module scope).
- MV3: use fetch (no XHR); be mindful of short worker lifetime on long requests.
- API keys must not be committed. Read apiKey from storage at call time and fail gracefully if missing.
- Batch MATCH_FIELDS into a single Claude request to reduce rate limiting; only call POLISH_ANSWER per unknown field after user input.
- Claude responses can include extra text; prompt "Respond ONLY with a valid JSON object. No explanation." but still robustly parse (trim, try JSON.parse, fall back to regex extraction and retry with a stricter prompt).
- Field detection needs multiple heuristics: <label for>, placeholder, aria-label, nearest preceding/question text; re-scan after ~500ms for lazy-loaded questions.
- Memory matching: implement a similarity threshold (~0.75) and store per-entry keywords to improve recall.

API specifics (what code depends on)
- Endpoint: https://api.anthropic.com/v1/messages
- Header: 'x-api-key' (value from chrome.storage.local apiKey). Include model and version per implementation (design doc uses claude-sonnet-4-20250514).

Pre-PR checklist (things an agent often forgets)
- Test on Google Forms and Typeform (both use React-controlled inputs).
- Verify React inputs change visually and in page JS (use native setter test).
- Verify unknown-field ask modal is injected into page (not a new window) and saves polished answers to formMemory.
- Confirm no API key or secret is present in repo (search for x-api-key, API_KEY, secret strings).

Where to look first when onboarding
- manifest.json -> background.js -> content.js -> profile/profile.html -> utils/storage.js -> formfill_agent_prompt.md

If you rename files or change host permissions
- Update manifest.json immediately — MV3 requires explicit host permissions for injection and network access.

Reference
- Reference design doc: formfill_agent_prompt.md (contains exact prompt text and UX flow).
