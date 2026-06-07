# Fix #3 — Ask Modal + POLISH_ANSWER Flow + Memory Save

## What You Are Implementing

When the extension encounters a form field it cannot auto-fill from the profile (an "unknown" field),
it should:

1. Inject a floating modal into the current page showing the field label
2. User types a rough/brief answer
3. Send that rough answer to background.js which calls Claude to polish it
4. Fill the form field with the polished answer
5. Save the field label + polished answer to chrome.storage as memory
6. Move to the next unknown field (if any) and repeat

This must work end to end before moving to any other fix.

---

## Files You Will Create or Modify

- `content.js` — inject modal, handle unknown fields queue, trigger polish flow
- `background.js` — implement POLISH_ANSWER handler with real Claude API call
- `utils/storage.js` — implement saveToMemory and findInMemory functions
- `ask/ask.css` — styles for the injected modal (do NOT use ask.html — inject directly into the page DOM)

You will NOT create a separate ask.html window. The modal is injected directly into the current
page as a div by content.js. This avoids Chrome popup sizing issues.

---

## Step 1 — Update utils/storage.js

Add these two functions. Do not remove anything already in this file.

### saveToMemory(fieldLabel, polishedAnswer)

Reads the current `formMemory` array from `chrome.storage.local`.
If an entry with the same fieldLabel already exists, update its polishedAnswer.
If not, push a new entry.
Save the updated array back to `chrome.storage.local`.

Each memory entry shape:
```json
{
  "fieldLabel": "Why do you want to join us?",
  "polishedAnswer": "I am drawn to this opportunity because...",
  "keywords": ["why join", "motivation", "interest", "join us"]
}
```

To generate keywords: lowercase the fieldLabel, split by spaces and punctuation,
filter out common stop words (a, an, the, is, are, do, you, your, me, my, we, our, in, of, to, for),
keep the remaining words as the keywords array.

### findInMemory(fieldLabel)

Reads `formMemory` from `chrome.storage.local`.
For each stored entry, compute an overlap score:
- Tokenize the incoming fieldLabel the same way as above (lowercase, split, remove stop words)
- Count how many tokens appear in the stored entry's keywords array
- Score = matching tokens / total tokens in the incoming label

If any entry has a score >= 0.6, return that entry's polishedAnswer.
If no match is found, return null.

Both functions must return Promises (use async/await or return new Promise).

---

## Step 2 — Update background.js

### Add POLISH_ANSWER message handler

Inside the existing `chrome.runtime.onMessage.addListener` block, add a new case for
`action === 'POLISH_ANSWER'`.

Expected incoming message shape:
```json
{
  "action": "POLISH_ANSWER",
  "fieldLabel": "Why do you want to join us?",
  "roughAnswer": "i like their work and want to learn new things"
}
```

**What to do inside the handler:**

1. Read `apiKey` and `userProfile` from `chrome.storage.local`
2. If `apiKey` is missing, send back:
   ```json
   { "success": false, "error": "API key not set. Please add it in your profile." }
   ```
3. Build this prompt and call the Claude API:

```
You are a professional assistant helping a final-year engineering student fill a recruitment or internship application form.

Student profile summary:
Name: {fullName}
College: {college}, {branch}, CGPA: {cgpa}
Skills: {skills}
Projects: {projects as a brief comma-separated list}
Career goal: {careerGoal}

The form field label is: "{fieldLabel}"
The student's rough answer is: "{roughAnswer}"

Rewrite the student's rough answer into 2 to 4 professional, clear, and genuine sentences suitable for a recruitment form.
- Do not invent new information. Only expand and polish what the student has said.
- Keep it natural and first-person.
- Do not use buzzwords like "synergy", "leverage", or "passionate about" unless the student used them.
- Return only the polished answer text. No explanation, no label, no quotes around it.
```

4. Call the Claude API using fetch:

```js
const response = await fetch('https://api.anthropic.com/v1/messages', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01'
  },
  body: JSON.stringify({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 300,
    messages: [{ role: 'user', content: prompt }]
  })
});
```

5. Parse the response:
```js
const data = await response.json();
const polishedAnswer = data.content[0].text.trim();
```

6. If parsing fails or `data.content` is missing, send back:
```json
{ "success": false, "error": "Claude did not return a valid response. Try again." }
```

7. On success, send back:
```json
{ "success": true, "polishedAnswer": "..." }
```

Wrap the entire handler in try/catch. On any error, send back `{ success: false, error: err.message }`.

Use `sendResponse` and return `true` from the listener so the async response is held open.

---

## Step 3 — Update content.js

### 3.1 — Import storage helpers

At the top of content.js add:
```js
// Memory helpers are called via chrome.runtime.sendMessage since
// content scripts cannot import ES modules directly.
// All storage calls go through background.js messages.
```

Note: content.js cannot directly call chrome.storage in all configurations.
Route saveToMemory and findInMemory through background.js messages instead.

Add two more message actions in background.js:
- `SAVE_MEMORY` — calls saveToMemory(fieldLabel, polishedAnswer) from storage.js
- `FIND_MEMORY` — calls findInMemory(fieldLabel) from storage.js and returns the result

### 3.2 — Unknown fields queue

After the existing field-matching logic runs and you have the filled map from background.js,
separate the results into two lists:

```js
const knownFields = [];   // { element, value }
const unknownFields = []; // { element, label }
```

Fill all knownFields immediately as before.

Then call `processUnknownQueue(unknownFields)` — a new async function you will write.

### 3.3 — processUnknownQueue(unknownFields)

This function processes unknown fields one at a time (not all at once).

```
for each unknownField in unknownFields:
  1. Scroll the element into view: element.scrollIntoView({ behavior: 'smooth', block: 'center' })
  2. Highlight the element with a temporary border: element.style.outline = '2px solid #6366f1'
  3. Check memory first — send FIND_MEMORY message to background with fieldLabel
  4. If memory returns a match:
       - Fill the field with the matched answer
       - Remove the outline
       - Continue to next field
  5. If no memory match:
       - Show the ask modal (see 3.4) with the fieldLabel
       - Wait for user to submit or skip (await a Promise that resolves when modal is closed)
       - If submitted: send POLISH_ANSWER message to background
         - Show a loading state in the modal ("Polishing your answer...")
         - On success: fill the field, save to memory via SAVE_MEMORY, close modal
         - On error: show the error in the modal, let user try again or skip
       - If skipped: remove outline, continue to next field
```

### 3.4 — injectAskModal(fieldLabel)

Write a function that injects a modal div into `document.body` and returns a Promise.
The Promise resolves with `{ action: 'submit', roughAnswer: '...' }` or `{ action: 'skip' }`.

**Modal HTML structure to inject:**

```html
<div id="smartfill-modal-overlay">
  <div id="smartfill-modal">
    <div id="smartfill-modal-header">
      <span id="smartfill-modal-logo">⚡ SmartFill</span>
      <button id="smartfill-modal-close">✕</button>
    </div>
    <p id="smartfill-modal-label-text">Couldn't auto-fill this field:</p>
    <p id="smartfill-modal-field-label">{fieldLabel}</p>
    <textarea id="smartfill-modal-input" placeholder="Type a rough answer, even a few words is fine..."></textarea>
    <p id="smartfill-modal-hint">AI will polish it into a professional answer.</p>
    <div id="smartfill-modal-actions">
      <button id="smartfill-modal-skip">Skip</button>
      <button id="smartfill-modal-submit">Polish & Fill ✦</button>
    </div>
    <p id="smartfill-modal-status"></p>
  </div>
</div>
```

**Modal CSS — inject as a `<style>` tag with id `smartfill-modal-styles` into document.head
(only once — check if it already exists before injecting):**

```css
#smartfill-modal-overlay {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 2147483647;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

#smartfill-modal {
  width: 340px;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 4px 24px rgba(0,0,0,0.12);
}

#smartfill-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

#smartfill-modal-logo {
  font-size: 13px;
  font-weight: 600;
  color: #6366f1;
}

#smartfill-modal-close {
  background: none;
  border: none;
  cursor: pointer;
  color: #9ca3af;
  font-size: 14px;
  padding: 0;
}

#smartfill-modal-label-text {
  font-size: 12px;
  color: #6b7280;
  margin: 0 0 4px 0;
}

#smartfill-modal-field-label {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  margin: 0 0 12px 0;
}

#smartfill-modal-input {
  width: 100%;
  height: 80px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  resize: none;
  box-sizing: border-box;
  outline: none;
  font-family: inherit;
}

#smartfill-modal-input:focus {
  border-color: #6366f1;
}

#smartfill-modal-hint {
  font-size: 11px;
  color: #9ca3af;
  margin: 6px 0 12px 0;
}

#smartfill-modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

#smartfill-modal-skip {
  background: none;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
  color: #6b7280;
}

#smartfill-modal-submit {
  background: #6366f1;
  border: none;
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
  color: #ffffff;
  font-weight: 500;
}

#smartfill-modal-submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

#smartfill-modal-status {
  font-size: 12px;
  color: #6b7280;
  margin: 8px 0 0 0;
  min-height: 16px;
  text-align: center;
}
```

**Modal behaviour:**

- Clicking ✕ or Skip resolves the Promise with `{ action: 'skip' }`
- Clicking "Polish & Fill":
  - Disable the submit button
  - Set status text to "Polishing your answer..."
  - Resolve the Promise with `{ action: 'submit', roughAnswer: textarea.value }`
- After the caller fills the field and saves memory, remove the modal from the DOM
- If an error occurs, re-enable the button, set status text to the error message

---

## Step 4 — Add SAVE_MEMORY and FIND_MEMORY to background.js

In the message listener, add:

**SAVE_MEMORY:**
```js
case 'SAVE_MEMORY':
  await saveToMemory(message.fieldLabel, message.polishedAnswer);
  sendResponse({ success: true });
  return true;
```

**FIND_MEMORY:**
```js
case 'FIND_MEMORY':
  const match = await findInMemory(message.fieldLabel);
  sendResponse({ success: true, match });
  return true;
```

Import saveToMemory and findInMemory from utils/storage.js at the top of background.js.

---

## Step 5 — End-to-End Test Checklist

After implementation, test in this exact order:

### Test A — Memory is empty, unknown field appears

1. Open this local test page:
```html
<!doctype html><body>
<label>Full Name<input type="text"></label>
<label>Email<input type="email"></label>
<label>Why do you want to join us?<textarea></textarea></label>
</body>
```
2. Click Fill This Form in the popup
3. Expected: Name and Email are filled automatically. Modal appears for "Why do you want to join us?"
4. Type: "i like the company and want to grow as a developer"
5. Click Polish & Fill
6. Expected: Status shows "Polishing your answer...", then the textarea on the page is filled with a polished 2-3 sentence answer. Modal disappears.

### Test B — Memory match works on second visit

1. Reload the same test page
2. Click Fill This Form again
3. Expected: All three fields fill automatically this time. Modal does NOT appear. The memory matched "Why do you want to join us?" and used the saved answer.

### Test C — Skip works

1. Open the test page again but clear memory from the popup first
2. Click Fill This Form
3. When the modal appears, click Skip
4. Expected: The textarea remains empty. No error. Extension moves on cleanly.

### Test D — Missing API key

1. Remove the API key from the profile page
2. Trigger a Polish & Fill
3. Expected: Modal shows the error "API key not set. Please add it in your profile." Submit button re-enables.

---

## What NOT to Do

- Do not use alert() or confirm() — always use the injected modal
- Do not process all unknown fields at the same time — always one at a time, in order
- Do not close the modal automatically on error — show the error and let the user retry or skip
- Do not use ask.html as a separate Chrome window or tab — the modal must be injected into the page
- Do not break the existing known-field filling logic while adding this