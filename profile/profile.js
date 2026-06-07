// Profile page script moved out of inline to satisfy CSP
document.addEventListener('DOMContentLoaded', () => {
  const PROFILE_FIELDS = ['fullName','email','phone','city','linkedin','github','college','degree','branch','duration','currentYear','cgpa','graduationYear','languages','frontend','backend','databases','tools','skills','aboutMe','careerGoal','preferredRole','strengths','weakness','whyHire'];

  async function read() {
    chrome.storage.local.get(['userProfile'], (res) => {
      const p = res.userProfile || {};
      PROFILE_FIELDS.forEach(f => {
        const el = document.getElementById(f);
        if (el) el.value = p[f] || '';
      });
      // Projects textarea
      const projTa = document.getElementById('projects');
      if (projTa) {
        const projects = (p.projects || []).map(pr => `${pr.name} - ${pr.description || ''} - ${pr.techStack || ''}`).join('\n');
        projTa.value = projects;
      }
      // Certifications textarea
      const certTa = document.getElementById('certifications');
      if (certTa) {
        certTa.value = (p.certifications || []).join('\n');
      }
    });
  }

  document.getElementById('save').addEventListener('click', () => {
    const profile = {};
    PROFILE_FIELDS.forEach(f => {
      const el = document.getElementById(f);
      if (el) profile[f] = el.value;
    });
    // Parse projects from textarea
    const projectsText = document.getElementById('projects').value.trim();
    profile.projects = projectsText
      ? projectsText.split('\n').filter(l => l.trim()).map(line => {
          const parts = line.split('|').map(s => s.trim());
          if (parts.length >= 3) return { name: parts[0], description: parts[1], techStack: parts[2] };
          const dash = line.split('-').map(s => s.trim());
          return { name: dash[0] || '', description: dash[1] || '', techStack: dash[2] || '' };
        })
      : [];
    // Parse certifications from textarea
    const certText = document.getElementById('certifications').value.trim();
    profile.certifications = certText ? certText.split('\n').filter(l => l.trim()) : [];
    
    chrome.storage.local.set({ userProfile: profile }, () => {
      document.getElementById('status').innerText = 'Saved.';
      setTimeout(() => document.getElementById('status').innerText = '', 2000);
    });
  });

  document.getElementById('importBtn').addEventListener('click', () => document.getElementById('importFile').click());

  document.getElementById('importFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseImport(text, f.name);
      showPreviewAndSave(parsed);
    };
    reader.readAsText(f);
  });

  function parseImport(mdText, fileName) {
    // Try JSON first
    let parsed = { userProfile: null, formMemory: null };
    try {
      const j = JSON.parse(mdText);
      // Accept shapes: { userProfile: {...} }, { formMemory: [...] }, or plain objects
      if (j && typeof j === 'object') {
        if (j.userProfile) parsed.userProfile = j.userProfile;
        if (j.formMemory) parsed.formMemory = j.formMemory;
        // plain userProfile
        if (!parsed.userProfile && !parsed.formMemory) {
          // if it's an array -> formMemory
          if (Array.isArray(j)) parsed.formMemory = j;
          else parsed.userProfile = j;
        }
        return parsed;
      }
    } catch (e) {
      // not json, fall through to md parsing
    }

    // Markdown parsing: try table or key:value lines
    const lines = mdText.split(/\r?\n/);
    const prof = {};
    // table rows like | Key | Value |
    for (const line of lines) {
      const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/);
      if (m) {
        const k = m[1].trim().toLowerCase();
        const v = m[2].trim();
        mapToProfile(k, v, prof);
      }
    }
    // key: value lines
    for (const line of lines) {
      const m = line.match(/^([^:]+?):\s*(.+)$/);
      if (m) {
        const k = m[1].trim().toLowerCase();
        const v = m[2].trim();
        mapToProfile(k, v, prof);
      }
    }

    // try projects section
    const proj = [];
    const pIndex = mdText.search(/(^|\n)#+\s*projects/i);
    if (pIndex >= 0) {
      const after = mdText.slice(pIndex).split(/\r?\n/).slice(1);
      let currentProject = null;
      for (const line of after) {
        // Stop at next major section (## Certifications, ## How, ## Currently, etc.)
        if (/^##\s+(Certifications|How I|Currently|Possible|Quick Facts)/i.test(line)) break;
        // New project heading: ### 1. Name
        const projMatch = line.match(/^###\s+(?:\d+\.\s+)?(.+)$/);
        if (projMatch) {
          if (currentProject) proj.push(currentProject);
          currentProject = { name: projMatch[1].trim(), description: '', techStack: '' };
          continue;
        }
        if (!currentProject) continue;
        // Tech stack line
        const techMatch = line.match(/\*\*Tech Stack\*\*:\s*(.+)/i);
        if (techMatch) { currentProject.techStack = techMatch[1].trim(); continue; }
        // "What it does" or description
        const descMatch = line.match(/\*\*What it does\*\*:\s*(.+)/i);
        if (descMatch) { currentProject.description = descMatch[1].trim(); continue; }
        // "My Role" adds to description
        const roleMatch = line.match(/\*\*My Role\*\*:\s*(.+)/i);
        if (roleMatch) { currentProject.description += ' ' + roleMatch[1].trim(); continue; }
        // First non-empty paragraph after heading (if no description yet)
        if (!currentProject.description && !currentProject.techStack && line.trim() && !line.startsWith('#')) {
          currentProject.description = line.trim();
        }
      }
      if (currentProject) proj.push(currentProject);
    }
    if (proj.length) prof.projects = proj;

    // Extract certifications
    const certIndex = mdText.search(/(^|\n)#+\s*certifications/i);
    if (certIndex >= 0) {
      const certLines = mdText.slice(certIndex).split(/\r?\n/).slice(1);
      const certs = [];
      for (const line of certLines) {
        if (/^##\s+/i.test(line) && !certs.length) break;
        if (/^##\s+(How|Currently|Possible|Quick)/i.test(line)) break;
        const certMatch = line.match(/^-\s*\*\*(.+?)\*\*\s*[—–-]\s*(.+)/);
        if (certMatch) certs.push(`${certMatch[1].trim()} — ${certMatch[2].trim()}`);
        else if (line.startsWith('-')) certs.push(line.slice(2).trim());
      }
      if (certs.length) prof.certifications = certs;
    }

    // Extract interview Q&A for strengths, weaknesses, whyHire
    const qaBlocks = mdText.split(/\n---\s*\n/);
    for (const block of qaBlocks) {
      const qMatch = block.match(/\*\*(.+)\?\*\*/i);
      const aMatch = block.match(/>\s*(.+)/);
      if (!qMatch || !aMatch) continue;
      const q = qMatch[1].toLowerCase();
      const a = aMatch[1].trim();
      if (q.includes('strength') && !prof.strengths) prof.strengths = a;
      else if (q.includes('weakness') && !prof.weakness) prof.weakness = a;
      else if (q.includes('why') && q.includes('hire') && !prof.whyHire) prof.whyHire = a;
    }

    parsed.userProfile = prof;
    return parsed;
  }

  function mapToProfile(key, value, prof) {
    const k = key.toLowerCase();
    if (k.includes('full name') || (k.includes('name') && !k.includes('project') && !k.includes('college'))) prof.fullName = prof.fullName || value;
    else if (k.includes('email')) prof.email = prof.email || value;
    else if (k.includes('phone') || k.includes('mobile')) prof.phone = prof.phone || value;
    else if (k.includes('city')) prof.city = prof.city || value;
    else if (k === 'linkedin') prof.linkedin = prof.linkedin || value;
    else if (k === 'github') prof.github = prof.github || value;
    else if (k.includes('college') || k.includes('institution')) prof.college = prof.college || value;
    else if (k.includes('degree')) prof.degree = prof.degree || value;
    else if (k.includes('branch') || k.includes('department')) prof.branch = prof.branch || value;
    else if (k.includes('duration')) prof.duration = prof.duration || value;
    else if (k.includes('cgpa') || k.includes('gpa')) prof.cgpa = prof.cgpa || value;
    else if (k.includes('graduation') || k.includes('grad year')) prof.graduationYear = prof.graduationYear || value;
    else if (k.includes('current year')) prof.currentYear = prof.currentYear || value;
    else if (k.includes('language')) prof.languages = prof.languages || value;
    else if (k.includes('frontend')) prof.frontend = prof.frontend || value;
    else if (k.includes('backend')) prof.backend = prof.backend || value;
    else if (k.includes('database')) prof.databases = prof.databases || value;
    else if (k.includes('tool')) prof.tools = prof.tools || value;
    else if (k.includes('skill') || k.includes('primary skill')) prof.skills = prof.skills || value;
    else if (k.includes('about')) prof.aboutMe = prof.aboutMe || value;
    else if (k.includes('career') || k.includes('goal')) prof.careerGoal = prof.careerGoal || value;
    else if (k.includes('preferred role')) prof.preferredRole = prof.preferredRole || value;
    else if (k.includes('available for')) prof.availableFor = prof.availableFor || value;
    else if (k.includes('strength')) prof.strengths = prof.strengths || value;
    else if (k.includes('weakness')) prof.weakness = prof.weakness || value;
    else if (k.includes('why hire') || k.includes('why should')) prof.whyHire = prof.whyHire || value;
  }

  function showPreviewAndSave(parsed) {
    const container = document.createElement('div');
    container.style.position = 'fixed'; container.style.left = '20px'; container.style.right = '20px'; container.style.top = '40px'; container.style.bottom = '40px'; container.style.background = '#fff'; container.style.zIndex = 2147483647; container.style.padding = '12px'; container.style.overflow = 'auto'; container.style.border = '1px solid #ddd'; container.id = 'importPreview';
    const close = () => { const el = document.getElementById('importPreview'); if (el) el.remove(); };
    const title = document.createElement('h3'); title.innerText = 'Import Preview'; container.appendChild(title);
    const info = document.createElement('p'); info.innerText = 'Review parsed data and choose where to save.'; container.appendChild(info);

    const profileBox = document.createElement('div'); profileBox.style.marginBottom = '12px';
    profileBox.innerHTML = '<h4>Profile</h4>';
    const profile = parsed.userProfile || {};
    const fields = ['fullName','email','phone','college','branch','cgpa','graduationYear','currentYear','city','linkedin','github','skills','aboutMe','careerGoal'];
    fields.forEach(f => {
      const row = document.createElement('div'); row.style.marginBottom = '6px';
      const label = document.createElement('label'); label.style.display='block'; label.innerText = f;
      const input = document.createElement('input'); input.value = profile[f] || '';
      input.style.width='100%'; input.dataset.field = f;
      row.appendChild(label); row.appendChild(input); profileBox.appendChild(row);
    });
    container.appendChild(profileBox);

    const memoryBox = document.createElement('div'); memoryBox.style.marginBottom='12px';
    memoryBox.innerHTML = '<h4>Memory Entries (optional)</h4>';
    const mem = parsed.formMemory || [];
    if (mem.length === 0) memoryBox.appendChild(document.createTextNode('No memory entries detected.'));
    else mem.forEach((m,i) => {
      const cb = document.createElement('input'); cb.type='checkbox'; cb.checked=true; cb.dataset.i=i;
      const span = document.createElement('span'); span.style.marginLeft='8px'; span.innerText = `${m.fieldLabel || m.label || 'unknown'} → ${m.polishedAnswer || m.answer || ''}`;
      const div = document.createElement('div'); div.appendChild(cb); div.appendChild(span); memoryBox.appendChild(div);
    });
    container.appendChild(memoryBox);

    const controls = document.createElement('div'); controls.style.display='flex'; controls.style.gap='8px';
    const saveProfileBtn = document.createElement('button'); saveProfileBtn.innerText='Save Profile (merge)';
    const replaceProfileBtn = document.createElement('button'); replaceProfileBtn.innerText='Replace Profile';
    const saveMemoryBtn = document.createElement('button'); saveMemoryBtn.innerText='Save Selected Memory Entries';
    const cancelBtn = document.createElement('button'); cancelBtn.innerText='Cancel';
    controls.appendChild(saveProfileBtn); controls.appendChild(replaceProfileBtn); controls.appendChild(saveMemoryBtn); controls.appendChild(cancelBtn);
    container.appendChild(controls);

    saveProfileBtn.addEventListener('click', () => {
      const newProfile = {};
      container.querySelectorAll('input[data-field]').forEach(inp => newProfile[inp.dataset.field]=inp.value);
      chrome.storage.local.get('userProfile', (res) => {
        const merged = Object.assign({}, res.userProfile || {}, newProfile);
        chrome.storage.local.set({ userProfile: merged }, () => { alert('Profile merged and saved.'); close(); });
      });
    });

    replaceProfileBtn.addEventListener('click', () => {
      const newProfile = {};
      container.querySelectorAll('input[data-field]').forEach(inp => newProfile[inp.dataset.field]=inp.value);
      chrome.storage.local.set({ userProfile: newProfile }, () => { alert('Profile replaced and saved.'); close(); });
    });

    saveMemoryBtn.addEventListener('click', async () => {
      const checkboxes = memoryBox.querySelectorAll('input[type=checkbox]');
      const toSave = [];
      checkboxes.forEach(cb => { if (cb.checked) { const i = Number(cb.dataset.i); toSave.push(mem[i]); } });
      for (const entry of toSave) {
        // normalize entry shape
        const fieldLabel = entry.fieldLabel || entry.label || entry.q || '';
        const polishedAnswer = entry.polishedAnswer || entry.answer || entry.a || '';
        await new Promise(r => chrome.runtime.sendMessage({ action: 'SAVE_MEMORY', fieldLabel, polishedAnswer }, r));
      }
      alert('Memory entries saved.'); close();
    });

    cancelBtn.addEventListener('click', () => close());

    document.body.appendChild(container);
  }
  read();
});
