// Extracted popup logic into a separate file to avoid CSP inline-script issues

// Track which tabs have had content.js injected to avoid redundant injections
const injectedTabs = new Set();

document.addEventListener('DOMContentLoaded', () => {
  const fillBtn = document.getElementById('fill');
  const editProfile = document.getElementById('editProfile');
  const memoryList = document.getElementById('memoryList');
  const editDetailsBtn = document.getElementById('editDetails');
  const inlineEdit = document.getElementById('inlineEdit');
  const inlineSave = document.getElementById('inlineSave');
  const inlineCancel = document.getElementById('inlineCancel');

  fillBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;

    fillBtn.disabled = true;
    
    // Helper to send message and capture runtime.lastError
    function sendRequest() {
      return new Promise((resolve) => {
        chrome.tabs.sendMessage(tab.id, { action: 'REQUEST_FIELDS' }, (resp) => {
          const err = chrome.runtime.lastError;
          resolve({ resp, err });
        });
      });
    }

    // Try sending first. If no response or an error, inject the content script once and retry.
    let { resp, err } = await sendRequest();
    if (err || !resp) {
      // Only inject if not already injected for this tab
      if (!injectedTabs.has(tab.id)) {
        try {
          console.log('Injecting content.js into tab', tab.id);
          await chrome.scripting.executeScript({ 
            target: { tabId: tab.id, allFrames: false }, 
            files: ['content.js'] 
          });
          injectedTabs.add(tab.id);
        } catch (e) {
          alert('Could not inject content script into this page. ' + (e && e.message));
          fillBtn.disabled = false;
          return;
        }
        // Small delay to allow script to initialize
        await new Promise(r => setTimeout(r, 300));
        const out = await sendRequest();
        resp = out.resp; err = out.err;
        if (err || !resp) {
          alert('No response from content script after injection. The page may block extensions or the form is inside an iframe.');
          fillBtn.disabled = false;
          return;
        }
      } else {
        // Already injected; likely content script not responding on this page
        alert('No response from content script. The page may block extensions or be inside an iframe.');
        fillBtn.disabled = false;
        return;
      }
    }

    // If content responded but reported an error, surface it
    if (resp && resp.ok === false) {
      alert('Fill failed: ' + (resp.error || 'Unknown error'));
      fillBtn.disabled = false;
      return;
    }
    fillBtn.disabled = false;
  });

  editProfile.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('profile/profile.html') });
  });

  function loadMemory() {
    chrome.storage.local.get('formMemory', (res) => {
      const mem = res.formMemory || [];
      memoryList.innerHTML = '';
      if (mem.length === 0) memoryList.innerText = 'No memory saved yet.';
      else {
        mem.forEach((m) => {
          const div = document.createElement('div');
          div.textContent = '✓ ' + m.fieldLabel;
          memoryList.appendChild(div);
        });
      }
    });
  }

  editDetailsBtn.addEventListener('click', () => {
    chrome.storage.local.get('userProfile', (res) => {
      const p = res.userProfile || {};
      document.getElementById('pf_fullName').value = p.fullName || '';
      document.getElementById('pf_email').value = p.email || '';
      document.getElementById('pf_phone').value = p.phone || '';
      document.getElementById('pf_college').value = p.college || '';
      document.getElementById('pf_branch').value = p.branch || '';
      document.getElementById('pf_cgpa').value = p.cgpa || '';
      document.getElementById('pf_skills').value = p.skills || '';
      document.getElementById('pf_aboutMe').value = p.aboutMe || '';
      const projects = (p.projects || []).map(pr => `${pr.name} - ${pr.description}`).join('\n');
      document.getElementById('pf_projects').value = projects;
      inlineEdit.style.display = 'block';
    });
  });

  inlineCancel.addEventListener('click', () => { inlineEdit.style.display = 'none'; });

  inlineSave.addEventListener('click', () => {
    const projectsText = document.getElementById('pf_projects').value.trim();
    const projects = projectsText
      ? projectsText.split('\n').filter(l => l.trim()).map(line => {
          const parts = line.split('-').map(s => s.trim());
          return { name: parts[0] || '', description: parts.slice(1).join('-').trim() || '' };
        })
      : [];
    const profile = {
      fullName: document.getElementById('pf_fullName').value,
      email: document.getElementById('pf_email').value,
      phone: document.getElementById('pf_phone').value,
      college: document.getElementById('pf_college').value,
      branch: document.getElementById('pf_branch').value,
      cgpa: document.getElementById('pf_cgpa').value,
      skills: document.getElementById('pf_skills').value,
      aboutMe: document.getElementById('pf_aboutMe').value,
      projects
    };
    chrome.storage.local.get('userProfile', (res) => {
      const merged = Object.assign({}, res.userProfile || {}, profile);
      chrome.storage.local.set({ userProfile: merged }, () => {
        inlineEdit.style.display = 'none';
        loadMemory();
      });
    });
  });

  loadMemory();

  // Backend URL configuration
  const backendUrlInput = document.getElementById('backendUrl');
  const saveBackendUrlBtn = document.getElementById('saveBackendUrl');
  const backendStatus = document.getElementById('backendStatus');

  // Load saved backend URL
  chrome.storage.local.get('backendUrl', (data) => {
    if (data.backendUrl) {
      backendUrlInput.value = data.backendUrl;
    }
  });

  saveBackendUrlBtn.addEventListener('click', async () => {
    let url = backendUrlInput.value.trim();
    if (!url) {
      backendStatus.textContent = 'Please enter a URL';
      backendStatus.style.color = '#cc0000';
      return;
    }
    // Strip trailing slash
    url = url.replace(/\/+$/, '');
    backendUrlInput.value = url;
    
    try {
      // Test connection to backend
      const resp = await fetch(`${url}/health`);
      const data = await resp.json();
      if (data.status === 'ok') {
        chrome.storage.local.set({ backendUrl: url }, () => {
          backendStatus.textContent = '✅ Connected and saved!';
          backendStatus.style.color = '#1a7a1a';
        });
      } else {
        // Save anyway with a warning
        chrome.storage.local.set({ backendUrl: url });
        backendStatus.textContent = '⚠️ Saved (unexpected health response)';
        backendStatus.style.color = '#cc6600';
      }
    } catch (err) {
      // Save anyway so user can fix later
      chrome.storage.local.set({ backendUrl: url });
      backendStatus.textContent = `⚠️ Saved (test failed: ${err.message.slice(0,30)})`;
      backendStatus.style.color = '#cc6600';
    }
  });
});
