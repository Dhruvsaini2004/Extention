// utils/storage.js — ES module exports for SmartFill memory helpers

const STOP_WORDS = new Set(['a','an','the','is','are','do','you','your','me','my','we','our','in','of','to','for']);

function tokenize(label) {
  if (!label) return [];
  return label
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map(s => s.trim())
    .filter(Boolean)
    .filter(s => !STOP_WORDS.has(s));
}

export async function saveToMemory(fieldLabel, polishedAnswer) {
  const res = await new Promise(r => chrome.storage.local.get('formMemory', r));
  const mem = res.formMemory || [];
  const keywords = tokenize(fieldLabel);
  const entry = { fieldLabel, polishedAnswer, keywords };
  const idx = mem.findIndex(e => (e.fieldLabel || '').toLowerCase() === (fieldLabel || '').toLowerCase());
  if (idx >= 0) mem[idx] = entry;
  else mem.push(entry);
  await new Promise(r => chrome.storage.local.set({ formMemory: mem }, r));
  return entry;
}

export async function findInMemory(fieldLabel) {
  const res = await new Promise(r => chrome.storage.local.get('formMemory', r));
  const mem = res.formMemory || [];
  const tokens = tokenize(fieldLabel);
  if (tokens.length === 0) return null;
  let best = null;
  let bestScore = 0;
  for (const e of mem) {
    if (!Array.isArray(e.keywords)) continue;
    let matchCount = 0;
    for (const t of tokens) if (e.keywords.includes(t)) matchCount++;
    const score = matchCount / tokens.length;
    if (score >= 0.6 && score > bestScore) {
      best = e;
      bestScore = score;
    }
  }
  return best || null;
}
