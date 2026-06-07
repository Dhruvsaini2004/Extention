# Upgrade — Intelligent Self-Learning Agent

## The Core Shift

The current extension does dumb label matching:
- "name" in label → fill name
- not recognized → mark UNKNOWN → ask user

This upgrade makes the extension intelligent:
- Send ALL form fields + full profile + full memory to Claude in one shot
- Claude reasons over everything and answers what it can
- Only fields Claude genuinely cannot answer go to the user
- Every new answer is saved to memory — so Claude has more context next time

Over time the agent becomes self-sufficient. It stops asking questions it has already
learned — even if the phrasing is different next time.

---

## How the Intelligence Works

### Before this upgrade:
```
field: "Why do you want to join us?"
system: not in profile → UNKNOWN → ask user
```

### After this upgrade:
```
field: "Why do you want to join us?"
Claude: I have careerGoal, aboutMe, projects in the profile.
        I can construct a genuine, relevant answer from these.
        → answers without asking

field: "What is your expected salary?"
Claude: No salary data in profile or memory.
        → marks as UNKNOWN → asks user
        → user answers → saved to memory
        → next form with "Expected CTC" → Claude finds it in memory → fills it
```

---

## What Changes

You will modify:

- `background.js` — replace the current MATCH_FIELDS handler with a new
  intelligent SMART_FILL handler
- `content.js` — call SMART_FILL instead of MATCH_FIELDS
- `utils/storage.js` — no changes needed, already handles memory

---

## Step 1 — New SMART_FILL Handler in background.js

Remove the old MATCH_FIELDS handler entirely. Replace it with SMART_FILL.

### Incoming message shape:
```json
{
  "action": "SMART_FILL",
  "fields": [
    { "elementId": "f0", "label": "Full Name", "type": "text" },
    { "elementId": "f1", "label": "Email Address", "type": "email" },
    { "elementId": "f2", "label": "Why do you want to join us?", "type": "textarea" },
    { "elementId": "f3", "label": "Expected CTC", "type": "text" }
  ]
}
```

### What to do:

1. Read `apiKey`, `userProfile`, and `formMemory` from `chrome.storage.local`

2. If apiKey is missing, return:
```json
{ "success": false, "error": "API key not set." }
```

3. Serialize memory as a readable string for the prompt:
```js
const memoryText = formMemory.length === 0
  ? "No memory yet."
  : formMemory.map(m => `Q: ${m.fieldLabel}\nA: ${m.polishedAnswer}`).join('\n\n');
```

4. Build the prompt:

```
You are an intelligent form-filling assistant helping a student complete recruitment and
internship application forms.

You have access to the student's full profile and a memory of answers they have given
to previous forms. Use both to answer as many fields as possible.

--- STUDENT PROFILE ---
Full Name: {fullName}
Email: {email}
Phone: {phone}
College: {college}
Branch: {branch}
CGPA: {cgpa}
Graduation Year: {graduationYear}
Current Year: {currentYear}
City: {city}
LinkedIn: {linkedin}
GitHub: {github}
Skills: {skills}
Projects:
{for each project: "- {name}: {description}"}
About Me: {aboutMe}
Career Goal: {careerGoal}

--- MEMORY (answers from previous forms) ---
{memoryText}

--- FORM FIELDS TO FILL ---
{for each field: "{elementId}: {label} (type: {type})"}

--- YOUR TASK ---
For each field, decide:
1. If you can answer it confidently from the profile or memory — provide the answer.
2. If the field is open-ended but you can reasonably infer a good answer from the
   profile context — provide that answer. Be natural and first-person.
3. If the field requires information genuinely not available (salary expectation,
   specific company knowledge, referral code, etc.) — return "UNKNOWN" for that field.

Rules:
- Never make up facts (fake company names, fake achievements, fake numbers).
- For subjective fields (Why join us, Tell us about yourself, Strengths, etc.) write
  2 to 4 natural, professional sentences based on the profile and memory context.
- For factual fields (name, email, CGPA) return the exact value from the profile.
- For fields like "Skills" return a clean comma-separated list.
- For fields where memory has a very similar past answer, adapt it slightly for context
  rather than copying it word for word.
- Return ONLY a valid JSON object. No explanation, no markdown, no extra text.

--- RESPONSE FORMAT ---
Return a single flat JSON object mapping elementId to the answer string or "UNKNOWN":
{
  "f0": "Dhruv Saini",
  "f1": "dhruvsaini0125@gmail.com",
  "f2": "I am drawn to this opportunity because...",
  "f3": "UNKNOWN"
}
```

5. Call Claude API:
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
    max_tokens: 1500,
    messages: [{ role: 'user', content: prompt }]
  })
});
```

6. Parse the response safely:
```js
const data = await response.json();
const rawText = data.content[0].text.trim();

// Strip markdown code fences if Claude wraps in ```json ... ```
const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();

let filledMap;
try {
  filledMap = JSON.parse(cleaned);
} catch (e) {
  sendResponse({ success: false, error: 'Claude returned invalid JSON. Try again.' });
  return true;
}
```

7. Send back:
```json
{ "success": true, "filledMap": { "f0": "Dhruv Saini", "f1": "...", "f2": "...", "f3": "UNKNOWN" } }
```

Wrap everything in try/catch. On any error send `{ success: false, error: err.message }`.

---

## Step 2 — Auto-Save Claude's Inferred Answers to Memory

After Claude returns the filledMap, before sending it back to content.js,
loop through the results and save any non-UNKNOWN answers for subjective fields to memory.

A field is "subjective" if its type is `textarea` OR if its label contains any of these
words: why, how, describe, tell, explain, motivation, goal, strength, weakness, challenge,
experience, interest, yourself, background, about.

```js
for (const field of fields) {
  const answer = filledMap[field.elementId];
  if (answer && answer !== 'UNKNOWN' && isSubjective(field.label)) {
    await saveToMemory(field.label, answer);
  }
}
```

This means every time Claude infers an answer for a subjective question, it is
automatically saved. Next time a similar question appears, Claude has it in memory
and can reuse or adapt it — without calling the API again for that field.

---

## Step 3 — Update content.js

Replace the `MATCH_FIELDS` message call with `SMART_FILL`:

```js
chrome.runtime.sendMessage(
  { action: 'SMART_FILL', fields: detectedFields },
  (response) => {
    if (!response.success) {
      showPopupStatus('Error: ' + response.error);
      return;
    }
    const filledMap = response.filledMap;
    // separate known and unknown as before
    // fill known fields immediately
    // pass unknown fields to processUnknownQueue
  }
);
```

Everything else in content.js (field detection, filling logic, processUnknownQueue,
modal) stays exactly the same.

---

## Step 4 — The Learning Loop (How it Gets Smarter)

Every answer flows back into memory through two paths:

### Path A — Claude infers an answer (subjective field)
```
Claude fills "Why do you want to join us?" from profile context
→ auto-saved to memory with label as key
→ next form with "Why are you interested in this role?" (different wording)
→ findInMemory finds it via keyword overlap
→ Claude also sees it in the memory block of the prompt
→ Claude adapts the saved answer to the new context
→ fills without asking
```

### Path B — User provides a rough answer
```
User types rough answer for "What is your expected salary?"
→ Claude polishes it
→ saved to memory
→ next form with "Expected CTC" or "Salary Expectation"
→ findInMemory finds it OR Claude sees it in memory block
→ fills automatically
```

Both paths grow the same memory store. The agent improves with every form filled.

---

## Step 5 — Smarter Memory Display in Popup

Update the popup to show memory meaningfully:

Instead of just "12 answers saved", show a list of remembered topics:

```
Memory (8 answers)
─────────────────────────────
✓ Why do you want to join us?
✓ Describe yourself
✓ Expected salary
✓ Your strongest skill
✓ A challenge you overcame
             [Clear Memory]
```

To implement: read `formMemory` from storage on popup open, display `fieldLabel`
for each entry in a scrollable list (max height 160px, overflow-y: auto).

---

## Step 6 — Test Cases

### Test A — Claude answers a subjective field without asking

Page:
```html
<label>Full Name<input type="text"></label>
<label>Tell us about yourself<textarea></textarea></label>
<label>What are your strongest technical skills?<textarea></textarea></label>
```

Expected:
- Full Name filled from profile
- "Tell us about yourself" — Claude constructs answer from aboutMe + projects.
  Modal does NOT appear.
- "What are your strongest technical skills?" — Claude constructs from skills list.
  Modal does NOT appear.
- Both subjective answers saved to memory automatically.

### Test B — Memory grows and reuses

1. Fill Test A form (memory now has "tell us about yourself" and "strongest skills")
2. Open a second page:
```html
<label>Introduce yourself briefly<textarea></textarea></label>
<label>Top technical skills<textarea></textarea></label>
```
3. Expected: Both filled automatically — Claude sees previous answers in memory
   block and reuses/adapts them. No modal.

### Test C — Genuinely unknown field still asks user

Page:
```html
<label>Expected CTC (LPA)<input type="text"></label>
```
Expected: Modal appears. User types "8 to 10 lpa". Claude polishes to a clean answer.
Saved to memory. Next time "Salary Expectation" appears — filled automatically.

### Test D — Form with 10+ mixed fields

Use a real Google Form or Typeform with a mix of factual and open-ended questions.
Expected: Most fields fill automatically. Only 1-2 genuinely unknown fields
trigger the modal. All new answers save to memory.

---

## What NOT to Do

- Do not call Claude once per field — always batch ALL fields in a single API call.
  One call per form, not one call per field. This is critical for performance and cost.
- Do not skip the memory block in the prompt even if memory is empty — send
  "No memory yet." so Claude knows the context.
- Do not save factual fields (name, email, CGPA) to memory — only subjective ones.
  Factual fields always come fresh from the profile.
- Do not hardcode field label patterns — let Claude decide what it can answer.
  The intelligence lives in the prompt, not in if/else chains.
- Do not remove the ask modal flow — it is still needed for genuinely unknown fields.
