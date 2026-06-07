import { saveToMemory, findInMemory } from './utils/storage.js';

// Minimal MV3 service worker converted to ES module
self.addEventListener('install', () => {
  self.skipWaiting();
});

async function readStorage(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, resolve);
  });
}

// Get the backend URL from storage (set by user in settings)
async function getBackendUrl() {
  const { backendUrl } = await readStorage(['backendUrl']);
  if (!backendUrl) {
    throw new Error('Backend URL not configured. Please set it in SmartFill settings.');
  }
  // Strip trailing slash to avoid double-slash issues
  return backendUrl.replace(/\/+$/, '');
}

function isSubjective(field) {
  if (!field) return false;
  const label = (field.label || '').toLowerCase();
  const subjectiveWords = ['why','how','describe','tell','explain','motivation','goal','strength','weakness','challenge','experience','interest','yourself','background','about'];
  if (field.type === 'textarea') return true;
  return subjectiveWords.some(w => label.includes(w));
}

// Call Gemini API through backend proxy (secure - API key never exposed to extension)
async function callGeminiWithPrompt(unusedApiKey, model, prompt, maxOutputTokens = 512) {
  // Get backend URL from storage
  const backendUrl = await getBackendUrl();
  
  const endpoint = `${backendUrl}/api/gemini/generate`;
  
  let res;
  try {
    console.log('Calling backend proxy:', endpoint.split('/api')[0] + '/api/...');
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt,
        maxOutputTokens: maxOutputTokens
      })
    });
  } catch (fetchErr) {
    console.error('Backend fetch failed:', fetchErr.message);
    throw new Error(`Network error: cannot reach backend at ${backendUrl}. Make sure the backend server is running.`);
  }
  
  // Check HTTP status
  if (!res.ok) {
    const statusText = res.statusText || 'Unknown error';
    let responseText = '';
    let responseJson = null;
    try {
      responseText = await res.text();
      try { responseJson = JSON.parse(responseText); } catch (e) { /* not json */ }
    } catch (e) {
      responseText = 'Could not read response';
    }
    console.error(`Backend error ${res.status}:`, responseText.slice(0, 500));
    
    // Extract actual Gemini error message if available
    const geminiError = responseJson?.error || responseJson?.details?.error?.message || '';
    const fullMessage = geminiError || responseText.slice(0, 200);
    
    if (res.status === 400) {
      throw new Error(`Bad request: ${fullMessage}`);
    } else if (res.status === 401) {
      throw new Error(`Backend unauthorized: ${fullMessage}`);
    } else if (res.status === 404) {
      throw new Error(`Gemini API error (404): ${fullMessage}`);
    } else if (res.status === 500) {
      throw new Error(`Backend server error: ${fullMessage}`);
    } else {
      throw new Error(`Backend error ${res.status}: ${statusText} - ${fullMessage}`);
    }
  }
  
  // Parse JSON response
  let data;
  try {
    data = await res.json();
  } catch (parseErr) {
    const text = await res.text();
    console.error('Backend response not JSON. Got:', text.slice(0, 500));
    throw new Error(`Backend returned non-JSON response: ${parseErr.message}`);
  }
  
  return data;
}

function extractGeneratedText(data) {
  if (!data) return '';
  
  // New v1beta1 API format: data.candidates[0].content.parts[0].text
  if (Array.isArray(data.candidates) && data.candidates.length) {
    const candidate = data.candidates[0];
    
    // New format: content.parts[].text
    if (candidate.content && Array.isArray(candidate.content.parts)) {
      const text = candidate.content.parts
        .map(part => part.text || '')
        .join('');
      if (text) return text;
    }
    
    // Fallback: older formats
    if (typeof candidate.output === 'string' && candidate.output) return candidate.output;
    if (typeof candidate.content === 'string' && candidate.content) return candidate.content;
    if (typeof candidate.text === 'string' && candidate.text) return candidate.text;
  }
  
  // Fallback: other response shapes
  if (typeof data.output === 'string') return data.output;
  if (Array.isArray(data.output)) {
    return data.output.map(o => (o?.content || '')).join('\n').trim();
  }
  if (Array.isArray(data.choices) && data.choices.length) {
    return data.choices.map(c => c.text || c.message?.content || '').join('\n').trim();
  }
  if (typeof data.result === 'string') return data.result;
  
  try { return JSON.stringify(data); } catch (e) { return '' }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.action) return;

  if (message.action === 'FIND_MEMORY') {
    (async () => {
      try {
        const match = await findInMemory(message.fieldLabel);
        sendResponse({ success: true, match });
      } catch (err) {
        sendResponse({ success: false, error: String(err) });
      }
    })();
    return true;
  }

  if (message.action === 'SAVE_MEMORY') {
    (async () => {
      try {
        await saveToMemory(message.fieldLabel, message.polishedAnswer);
        sendResponse({ success: true });
      } catch (err) {
        sendResponse({ success: false, error: String(err) });
      }
    })();
    return true;
  }

  if (message.action === 'POLISH_ANSWER') {
    (async () => {
      try {
        const { userProfile } = await readStorage(['userProfile']);
        const fieldLabel = message.fieldLabel || '';
        const roughAnswer = message.roughAnswer || '';

        // Build brief profile summary
        const p = userProfile || {};
        const profileSummary = `Name: ${p.fullName || ''}\nCollege: ${p.college || ''}, ${p.branch || ''}, CGPA: ${p.cgpa || ''}\nSkills: ${p.skills || ''}\nProjects: ${(p.projects || []).map(pr => pr.name).join(', ')}\nCareer goal: ${p.careerGoal || ''}`;

        const prompt = `You are a professional assistant helping a final-year engineering student fill a recruitment or internship application form.\n\nStudent profile summary:\n${profileSummary}\n\nThe form field is: "${fieldLabel}"\nThe student's rough answer is: "${roughAnswer}"\n\nRewrite the student's rough answer into 2 to 4 professional, clear, and genuine sentences suitable for a recruitment form.\n- Do not invent new information. Only expand and polish what the student has said.\n- Keep it natural and first-person.\n- Do not use buzzwords like \"synergy\", \"leverage\", or \"passionate about\" unless the student used them.\n- Return only the polished answer text. No explanation, no label, no quotes around it.`;

        let data;
        try {
          data = await callGeminiWithPrompt(null, 'gemini-pro', prompt, 300);
        } catch (apiErr) {
          console.error('POLISH_ANSWER: Gemini error:', apiErr.message);
          sendResponse({ success: false, error: `${apiErr.message}` });
          return;
        }
        
        const polished = extractGeneratedText(data).trim();
        if (!polished) {
          sendResponse({ success: false, error: 'Model did not return a valid response. Try again.' });
          return;
        }
        sendResponse({ success: true, polishedAnswer: polished });
      } catch (err) {
        sendResponse({ success: false, error: String(err) });
      }
    })();
    return true;
  }

  if (message.action === 'SMART_FILL') {
    (async () => {
      try {
        const { userProfile, formMemory } = await readStorage(['userProfile', 'formMemory']);

        const fields = message.fields || [];

        const p = userProfile || {};
        const projectsText = (p.projects || []).map(pr => `- ${pr.name}: ${pr.description}${pr.techStack ? ' (Tech: ' + pr.techStack + ')' : ''}`).join('\n');
        const certsText = (p.certifications || []).join('\n- ');

        const profileText = [
          `Full Name: ${p.fullName || ''}`,
          `Email: ${p.email || ''}`,
          `Phone: ${p.phone || ''}`,
          `City: ${p.city || ''}`,
          `LinkedIn: ${p.linkedin || ''}`,
          `GitHub: ${p.github || ''}`,
          `College: ${p.college || ''}`,
          `Degree: ${p.degree || ''}`,
          `Branch: ${p.branch || ''}`,
          `Duration: ${p.duration || ''}`,
          `Current Year: ${p.currentYear || ''}`,
          `CGPA: ${p.cgpa || ''}`,
          `Graduation Year: ${p.graduationYear || ''}`,
          `Languages: ${p.languages || ''}`,
          `Frontend: ${p.frontend || ''}`,
          `Backend: ${p.backend || ''}`,
          `Databases: ${p.databases || ''}`,
          `Tools: ${p.tools || ''}`,
          `Skills: ${p.skills || ''}`,
          `About Me: ${p.aboutMe || ''}`,
          `Career Goal: ${p.careerGoal || ''}`,
          `Preferred Role: ${p.preferredRole || ''}`,
          `Available For: ${p.availableFor || ''}`,
          '',
          'Projects:',
          projectsText || 'None listed',
          '',
          'Certifications:',
          certsText || 'None listed',
          '',
          'Interview Strengths:',
          p.strengths || 'Problem solving, building end-to-end projects independently, learning new tools quickly',
          '',
          'Weakness:',
          p.weakness || 'Sometimes spend too much time finding the perfect solution before starting to build',
          '',
          'Why Hire:',
          p.whyHire || 'I build things that solve real problems. Comfortable across the full stack. I learn new technologies quickly and use AI tools effectively to boost productivity.',
        ].filter(Boolean).join('\n');

        const fieldsText = fields.map(f => `${f.elementId}: ${f.label} (type: ${f.type})`).join('\n');

        const prompt = `You are a smart form-filling assistant. Based on the student profile below, fill every form field dynamically. Return ONLY valid JSON. No explanation, no markdown, no code fences.

CRITICAL RULES:
- For factual fields (name, email, phone, CGPA, college, branch, graduation year, skills, github, linkedin) return the exact value from the profile.
- For open-ended fields (tell us about yourself, why should we hire you, strengths, describe a project, experience, etc.) DYNAMICALLY write 2-4 natural professional sentences derived from the profile context. Never copy-paste the same answer for different questions — adapt your response to match what the question is actually asking.
- For "university name" or "institution" fields → return the college name.
- For fields requiring info genuinely not available (salary, specific company knowledge, referral code) → return "UNKNOWN".

Student Profile:
${profileText}

Form fields to fill:
${fieldsText}

Return a JSON object mapping each field elementId to the answer string or "UNKNOWN". Example: {"sf_0_abc":"Dhruv Saini","sf_1_def":"I am a final-year CSE student..."}`;

        console.log('SMART_FILL: calling model; fields=', fields.length);
        let data;
        try {
          data = await callGeminiWithPrompt(null, 'gemini-pro', prompt, 1500);
        } catch (apiErr) {
          console.error('SMART_FILL: Gemini error:', apiErr.message);
          sendResponse({ success: false, error: `${apiErr.message}` });
          return;
        }
        
        let rawText = extractGeneratedText(data).trim();
        console.log('SMART_FILL: raw model output:', rawText.slice(0, 2000));
        
        // Aggressive cleanup: strip all markdown fences, "Here is", "Below is", etc.
        let cleaned = rawText
          .replace(/^```[\w]*\s*/gm, '')
          .replace(/```\s*$/gm, '')
          .replace(/^[^{\[]*/m, '')   // strip everything before first { or [
          .replace(/[^}\]]*$/m, '')   // strip everything after last } or ]
          .trim();
        
        console.log('SMART_FILL: cleaned for parsing:', cleaned.slice(0, 500));
        
        let filledMap;
        
        // Attempt 1: Direct parse of cleaned text
        try {
          filledMap = JSON.parse(cleaned);
          console.log('SMART_FILL: Direct parse succeeded');
        } catch (e) {
          console.log('SMART_FILL: Direct parse failed, attempting extraction...');
          
          // Attempt 2: Extract first JSON object using regex
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              filledMap = JSON.parse(jsonMatch[0]);
              console.log('SMART_FILL: Regex extraction succeeded');
            } catch (e2) {
              console.log('SMART_FILL: Regex extraction parse failed');
            }
          }
          
          // Attempt 3: Strict retry with a simple prompt
          if (!filledMap) {
            const strictPrompt = `Return ONLY a valid JSON object mapping these field IDs to answers. No explanation. No markdown.\n\nFields: ${fields.map(f => f.elementId + ' (' + f.label + ')').join(', ')}\n\nProfile: Name=${p.fullName||''}, Email=${p.email||''}, Phone=${p.phone||''}, College=${p.college||''}, Skills=${p.skills||''}, About=${p.aboutMe||''}\n\nFormat: {"fieldId":"answer"}`;
            console.log('SMART_FILL: Sending strict retry prompt');
            try {
              const retryData = await callGeminiWithPrompt(null, 'gemini-pro', strictPrompt, 800);
              const retryRawText = extractGeneratedText(retryData).trim();
              console.log('SMART_FILL: Strict retry output:', retryRawText.slice(0, 1000));
              
              // Same aggressive cleanup on retry
              let retryCleaned = retryRawText
                .replace(/^```[\w]*\s*/gm, '')
                .replace(/```\s*$/gm, '')
                .replace(/^[^{\[]*/m, '')
                .replace(/[^}\]]*$/m, '')
                .trim();
              
              try {
                filledMap = JSON.parse(retryCleaned);
                console.log('SMART_FILL: Strict retry succeeded');
              } catch (e3) {
                const retryMatch = retryRawText.match(/\{[\s\S]*\}/);
                if (retryMatch) {
                  try {
                    filledMap = JSON.parse(retryMatch[0]);
                    console.log('SMART_FILL: Strict retry regex extraction succeeded');
                  } catch (e4) {
                    console.error('SMART_FILL: All parsing attempts failed');
                  }
                }
              }
            } catch (retryErr) {
              console.error('SMART_FILL: Retry API error:', retryErr.message);
            }
          }
        }
        
        if (!filledMap) {
          console.error('SMART_FILL: Failed to parse model JSON after all attempts. rawText length=', rawText.length);
          sendResponse({ success: false, error: 'Model returned invalid JSON after retry. Try again.' });
          return;
        }

        // No auto-save to memory — answers are generated dynamically from profile
        // Memory is only used for answers the user explicitly provides via the modal (POLISH_ANSWER)

        sendResponse({ success: true, filledMap });
      } catch (err) {
        sendResponse({ success: false, error: String(err) });
      }
    })();
    return true;
  }
});
