# Project Prompt: SmartFill — AI-Powered Form Filler Browser Extension

## Project Overview

Build a Chrome browser extension that automatically fills web forms (Google Forms, Typeform, company portals, etc.) using a saved user profile. When it encounters unknown or open-ended fields, it asks the user for a rough answer, polishes it using AI, fills the form, and saves the new answer to memory for future use. Over time, the extension becomes smarter — asking fewer questions as memory grows.

---

## Tech Stack

- **Extension**: Chrome Extension Manifest V3 (HTML + CSS + Vanilla JS)
- **AI**: Claude API (`claude-sonnet-4-20250514`) via `fetch` from background service worker
- **Storage**: `chrome.storage.local` for profile + memory
- **Content Script**: Vanilla JS for DOM manipulation (reading + filling form fields)

---

## Folder Structure

```
smartfill-extension/
├── manifest.json
├── background.js              # Service worker — handles Claude API calls
├── content.js                 # Injected into web pages — reads & fills form fields
├── popup/
│   ├── popup.html             # Extension popup UI
│   ├── popup.css
│   └── popup.js
├── profile/
│   ├── profile.html           # One-time profile setup page
│   ├── profile.css
│   └── profile.js
├── ask/
│   ├── ask.html               # Popup shown when unknown field is found
│   ├── ask.css
│   └── ask.js
└── utils/
    └── storage.js             # Helper functions for chrome.storage read/write
```

---

## Step-by-Step Build Plan

---

### STEP 1 — Project Setup & Manifest

Create `manifest.json` with the following configuration:

- `manifest_version`: 3
- `name`: SmartFill
- `permissions`: `["storage", "activeTab", "scripting"]`
- `host_permissions`: `["<all_urls>"]`
- `background`: point to `background.js` as service worker
- `action`: point to `popup/popup.html` as the extension popup
- `content_scripts`: inject `content.js` on all URLs (`"matches": ["<all_urls>"]`)

---

### STEP 2 — User Profile Setup Page (`profile/`)

Build a full-page profile form that the user fills once. This is opened automatically on first install or from the popup settings button.

**Fields to collect:**

```
Full Name
Email Address
Phone Number
College Name
Branch / Department
CGPA
Graduation Year
Current Year of Study
City
LinkedIn URL
GitHub URL
Portfolio/Website URL
Skills (comma separated)
Projects (name and one-line description each — allow up to 5)
About Me (2-3 lines about yourself)
Career Goal (what kind of role are you targeting)
```

**Storage format** — save to `chrome.storage.local` under key `userProfile` as a flat JSON object:

```json
{
  "fullName": "Dhruv Saini",
  "email": "dhruvsaini0125@gmail.com",
  "phone": "9058182471",
  "college": "ABES Engineering College",
  "branch": "Computer Science and Engineering",
  "cgpa": "7.63",
  "graduationYear": "2027",
  "currentYear": "4th Year",
  "city": "Ghaziabad",
  "linkedin": "https://www.linkedin.com/in/dhruv-saini-27a30a296/",
  "github": "https://github.com/Dhruvsaini2004",
  "portfolio": "",
  "skills": "React.js, Node.js, Express.js, MongoDB, MySQL, JavaScript, C, C++, Tailwind CSS, GSAP, Git, GitHub",
  "projects": [
    { "name": "SnapTick", "description": "AI-powered attendance system using face recognition" },
    { "name": "TransIt", "description": "Expense tracker and bill splitter for hostel students" },
    { "name": "Moodify", "description": "Mood-based song recommender using MERN stack" }
  ],
  "aboutMe": "I am a 4th year CSE student passionate about full-stack development and building practical AI-powered tools.",
  "careerGoal": "Full-stack developer or SDE role at a product-based company"
}
```

**On save**: write to `chrome.storage.local` and show a success message. Add a button to go back to the popup.

---

### STEP 3 — Memory Storage System (`utils/storage.js`)

Alongside the profile, maintain a separate memory store under key `formMemory` in `chrome.storage.local`.

Memory is an array of objects, each representing a learned Q&A pair:

```json
[
  {
    "fieldLabel": "Why do you want to join us?",
    "polishedAnswer": "I am drawn to this opportunity because it aligns with my passion for building impactful software products and my goal to grow as a full-stack developer in a collaborative environment.",
    "keywords": ["why join", "motivation", "interest in company"]
  },
  {
    "fieldLabel": "Describe yourself in a few words",
    "polishedAnswer": "I am a motivated final-year CSE student with hands-on experience in full-stack development and a strong interest in building AI-powered applications.",
    "keywords": ["describe yourself", "about you", "introduction"]
  }
]
```

**Write helper**: `saveToMemory(fieldLabel, polishedAnswer)` — adds new entry or updates existing one if label is similar.

**Read helper**: `findInMemory(fieldLabel)` — searches memory by comparing field label against stored keywords using fuzzy/similarity matching. Returns best match if similarity is above a threshold, else returns null.

---

### STEP 4 — Content Script (`content.js`)

This script runs on every page. It is responsible for:

**4.1 — Detecting form fields**

When the user clicks "Fill Form" in the popup:
- Query all visible input, textarea, and select elements on the page
- For each field, extract its label text by checking: `<label>` tag linked via `for` attribute, `placeholder` attribute, `aria-label`, nearest parent text, or question text in the DOM above the input
- Build an array of detected fields:

```json
[
  { "elementId": "input_0", "label": "Full Name", "type": "text" },
  { "elementId": "input_1", "label": "Email Address", "type": "email" },
  { "elementId": "input_2", "label": "Why do you want to join us?", "type": "textarea" }
]
```

**4.2 — Sending fields to background for AI matching**

Send the array of detected fields via `chrome.runtime.sendMessage` to `background.js` with the action `MATCH_FIELDS`. Background will return a filled map:

```json
{
  "input_0": "Dhruv Saini",
  "input_1": "dhruvsaini0125@gmail.com",
  "input_2": "UNKNOWN"
}
```

**4.3 — Filling known fields**

For each field where the answer is not `"UNKNOWN"`, use `element.value = answer` to fill the input. For React-controlled inputs (common in Google Forms / Typeform), also trigger a native input event:

```js
const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
nativeInputValueSetter.call(element, value);
element.dispatchEvent(new Event('input', { bubbles: true }));
```

**4.4 — Handling unknown fields**

For each field marked `"UNKNOWN"`, open the `ask/ask.html` popup (as a Chrome extension popup or injected modal) with the field label shown to the user. Wait for the user's rough input, send it to background for AI polishing, receive the polished answer, fill the field, and save to memory.

---

### STEP 5 — Background Service Worker (`background.js`)

This handles all Claude API communication. It listens for messages from `content.js`.

**5.1 — Handle `MATCH_FIELDS` action**

On receiving the field list and user profile, build a prompt for Claude:

```
You are a form-filling assistant. Given the user's profile and a list of form field labels, 
return a JSON object mapping each field's elementId to the best matching value from the profile.

If a field clearly matches a profile value (e.g. "Full Name", "Email", "CGPA"), return the value.
If a field is a subjective/open-ended question that cannot be answered from profile data alone 
(e.g. "Why do you want to join?", "Describe a challenge you faced"), return "UNKNOWN".

User Profile:
{INSERT FULL PROFILE JSON}

Form Fields:
{INSERT FIELDS ARRAY}

Respond ONLY with a valid JSON object. No explanation.
```

Call the Claude API and parse the response JSON. Return it to the content script.

**5.2 — Handle `POLISH_ANSWER` action**

On receiving a rough user answer for an unknown field, build a prompt:

```
You are a professional assistant helping a student fill a recruitment form.

The form field is: "{fieldLabel}"
The student provided this rough answer: "{roughAnswer}"
Their profile summary: {brief profile summary}

Rewrite the answer in 2-4 professional, clear sentences suitable for a recruitment form. 
Do not make up information. Only expand and polish what the student said.
Return only the polished answer text, no explanation.
```

Call Claude API and return the polished answer to the content script.

---

### STEP 6 — Ask Modal (`ask/`)

When an unknown field is encountered, inject a floating modal into the current page (do not use a separate window). The modal should:

- Show the field label clearly: *"We couldn't auto-fill this field:"*
- Show the label in bold: e.g. **"Why do you want to join us?"**
- Provide a textarea for the user to type a rough/brief answer
- Have a "Polish & Fill" button
- Have a "Skip" button
- On submit: send rough answer to background for polishing → receive polished answer → fill the field → save to memory → close modal → move to next unknown field

Style the modal to be minimal, non-blocking, and positioned at the bottom-right of the screen.

---

### STEP 7 — Popup UI (`popup/`)

The main extension popup (shown when clicking the extension icon) should have:

- Extension name and logo at the top
- A large primary button: **"Fill This Form"** — triggers content script to scan and fill the current tab's form
- A status area showing: "X fields filled | Y fields need your input"
- A secondary button: **"Edit My Profile"** — opens `profile.html` in a new tab
- A small section: **"Memory"** — shows count of learned answers (e.g. "12 answers saved") with a "Clear Memory" button

---

### STEP 8 — Memory Matching Logic

In `background.js`, before sending a field to Claude as `UNKNOWN`, first check the memory store:

```
For each unknown field label:
  1. Call findInMemory(fieldLabel)
  2. If a match is found with similarity > 0.75, use the stored polished answer directly
  3. Only mark as UNKNOWN (and ask the user) if no memory match is found
```

For similarity matching, use a simple keyword overlap score or Levenshtein distance — no external library needed, implement it in `utils/storage.js`.

---

### STEP 9 — First Install Flow

In `background.js`, listen for `chrome.runtime.onInstalled` event:

```js
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get('userProfile', (data) => {
    if (!data.userProfile) {
      chrome.tabs.create({ url: chrome.runtime.getURL('profile/profile.html') });
    }
  });
});
```

This opens the profile setup page automatically on first install.

---

### STEP 10 — API Key Setup

Store the Claude API key securely in `chrome.storage.local` under key `apiKey`. Add an input field in the profile page for the user to paste their API key once. All Claude API calls in `background.js` should read the key from storage before making requests.

```js
chrome.storage.local.get('apiKey', ({ apiKey }) => {
  fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({ ... })
  });
});
```

---

## Build Order (Recommended)

1. `manifest.json` + folder structure
2. `utils/storage.js` — profile read/write + memory helpers
3. `profile/` — profile setup page (save profile to storage)
4. `background.js` — Claude API integration (MATCH_FIELDS + POLISH_ANSWER)
5. `content.js` — field detection + filling logic
6. `ask/` — unknown field modal
7. `popup/` — main popup UI + Fill Form trigger
8. Memory matching logic in background.js
9. First install flow
10. Testing on Google Forms, Typeform, and college portals

---

## Key Things to Be Careful About

- **React-controlled inputs**: Google Forms and Typeform use React. Simple `element.value = x` won't trigger re-render. Always fire a native `input` event after setting value.
- **Dynamic forms**: Some forms load questions lazily. Re-scan fields after a short delay (500ms) if initial scan finds fewer than expected fields.
- **Rate limiting**: Batch all known fields into a single Claude API call. Only call the API again per-field for unknown ones.
- **CORS**: Chrome extension service workers can make cross-origin fetch calls freely — no CORS issues.
- **Manifest V3**: Background scripts are service workers. They cannot use `XMLHttpRequest` — use `fetch` only. They also go inactive after ~30 seconds of inactivity.
