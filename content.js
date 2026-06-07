// content script: detect inputs and respond to messages from popup

// Guard against duplicate script execution
if (window.__SMARTFILL_CONTENT_LOADED) {
  console.log('SmartFill content script already loaded');
} else {
  window.__SMARTFILL_CONTENT_LOADED = true;
  console.log('SmartFill content script loaded');
}

(function () {
  // Helper function to find a good label for an element (Google Forms / Typeform compatible)
  function findLabelFor(el) {
    let label = '';
    
    // 1. Check explicit <label for="id">
    if (el.id) {
      const labelEl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (labelEl) label = labelEl.innerText?.trim();
    }
    
    // 2. Check aria-labelledby
    if (!label && el.getAttribute('aria-labelledby')) {
      const labelledById = el.getAttribute('aria-labelledby');
      const labelledEl = document.getElementById(labelledById);
      if (labelledEl) label = labelledEl.innerText?.trim();
    }
    
    // 3. Check if element is inside a <label>
    if (!label) {
      const parentLabel = el.closest('label');
      if (parentLabel) label = parentLabel.innerText?.trim();
    }
    
    // 4. Walk up ancestors (up to 4 levels) and check for visible text nodes (Google Forms question text)
    if (!label) {
      let parent = el.parentElement;
      for (let i = 0; i < 4 && parent; i++) {
        const text = parent.innerText?.trim();
        if (text && text.length < 500) { // reasonable length for a label
          label = text;
          break;
        }
        parent = parent.parentElement;
      }
    }
    
    // 5. Check previous siblings (up to 3) for text/question elements
    if (!label) {
      let prev = el.previousElementSibling;
      let count = 0;
      while (prev && count < 3) {
        const text = prev.innerText?.trim();
        if (text && text.length < 500) {
          label = text;
          break;
        }
        prev = prev.previousElementSibling;
        count++;
      }
    }
    
    return label;
  }

  // Simple field scanner
  function scanFields() {
    const els = Array.from(document.querySelectorAll('input, textarea, select'))
      .filter((el) => el.offsetParent !== null);
    return els.map((el, i) => {
      const id = el.getAttribute('data-smartfill-id') || `sf_${i}_${Math.random().toString(36).slice(2,8)}`;
      el.setAttribute('data-smartfill-id', id);
      
      // label extraction heuristics (improved for Google Forms / Typeform)
      let label = findLabelFor(el);
      
      // Fallback heuristics
      if (!label && el.placeholder) label = el.placeholder.trim();
      if (!label && el.getAttribute('aria-label')) label = el.getAttribute('aria-label').trim();
      if (!label && el.labels && el.labels.length) label = el.labels[0].innerText?.trim();
      
      return { elementId: id, label: label || el.name || el.type || 'field', type: el.tagName.toLowerCase() };
    });
  }

  // Debug helper: log scanned fields
  function debugScan() {
    const f = scanFields();
    console.log('SmartFill scanned fields:', f.map(x => ({ id: x.elementId, label: x.label, type: x.type }))); // non-sensitive
    return f;
  }

  function sendMessageAsync(msg) {
    return new Promise((resolve) => chrome.runtime.sendMessage(msg, (r) => resolve(r)));
  }

  function setNativeValue(el, value) {
    if (!el) return;
    try {
      const tag = (el.tagName || '').toLowerCase();
      
      // Handle <select>
      if (tag === 'select') {
        el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      
      // Handle checkboxes and radios
      if (el.type === 'checkbox' || el.type === 'radio') {
        el.checked = !!value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      
      // Handle contenteditable
      if (el.isContentEditable) {
        el.innerText = value;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: String(value) }));
        return;
      }
      
      // React-friendly setter: use prototype setter if available
      const proto = Object.getPrototypeOf(el);
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.set === 'function') {
        desc.set.call(el, value);
      } else {
        el.value = value;
      }
    } catch (e) {
      try { el.value = value; } catch (_) {}
    }
    
    // Simulate user input events
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: String(value) }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    
    // Small blur to trigger frameworks that listen on blur
    try { el.blur(); } catch (_) {}
  }

  async function injectAskModal(fieldLabel) {
    // inject styles once
    if (!document.getElementById('smartfill-modal-styles')) {
      const css = `#smartfill-modal-overlay{position:fixed;bottom:24px;right:24px;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}#smartfill-modal{width:340px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:16px;box-shadow:0 4px 24px rgba(0,0,0,0.12)}#smartfill-modal-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}#smartfill-modal-logo{font-size:13px;font-weight:600;color:#6366f1}#smartfill-modal-close{background:none;border:none;cursor:pointer;color:#9ca3af;font-size:14px;padding:0}#smartfill-modal-label-text{font-size:12px;color:#6b7280;margin:0 0 4px 0}#smartfill-modal-field-label{font-size:14px;font-weight:600;color:#111827;margin:0 0 12px 0}#smartfill-modal-input{width:100%;height:80px;border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px;font-size:13px;resize:none;box-sizing:border-box;outline:none;font-family:inherit}#smartfill-modal-input:focus{border-color:#6366f1}#smartfill-modal-hint{font-size:11px;color:#9ca3af;margin:6px 0 12px 0}#smartfill-modal-actions{display:flex;gap:8px;justify-content:flex-end}#smartfill-modal-skip{background:none;border:1px solid #e5e7eb;border-radius:8px;padding:6px 14px;font-size:13px;cursor:pointer;color:#6b7280}#smartfill-modal-submit{background:#6366f1;border:none;border-radius:8px;padding:6px 14px;font-size:13px;cursor:pointer;color:#ffffff;font-weight:500}#smartfill-modal-submit:disabled{opacity:0.6;cursor:not-allowed}#smartfill-modal-status{font-size:12px;color:#6b7280;margin:8px 0 0 0;min-height:16px;text-align:center}`;
      const style = document.createElement('style');
      style.id = 'smartfill-modal-styles';
      style.textContent = css;
      document.head.appendChild(style);
    }

    return new Promise((resolve) => {
      // remove existing modal if any
      const existing = document.getElementById('smartfill-modal-overlay');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'smartfill-modal-overlay';
      overlay.innerHTML = `
        <div id="smartfill-modal">
          <div id="smartfill-modal-header">
            <span id="smartfill-modal-logo">⚡ SmartFill</span>
            <button id="smartfill-modal-close">✕</button>
          </div>
          <p id="smartfill-modal-label-text">Couldn't auto-fill this field:</p>
          <p id="smartfill-modal-field-label">${escapeHtml(fieldLabel)}</p>
          <textarea id="smartfill-modal-input" placeholder="Type a rough answer, even a few words is fine..."></textarea>
          <p id="smartfill-modal-hint">AI will polish it into a professional answer.</p>
          <div id="smartfill-modal-actions">
            <button id="smartfill-modal-skip">Skip</button>
            <button id="smartfill-modal-submit">Polish & Fill ✦</button>
          </div>
          <p id="smartfill-modal-status"></p>
        </div>
      `;
      document.body.appendChild(overlay);

      const closeBtn = document.getElementById('smartfill-modal-close');
      const skipBtn = document.getElementById('smartfill-modal-skip');
      const submitBtn = document.getElementById('smartfill-modal-submit');
      const input = document.getElementById('smartfill-modal-input');
      const status = document.getElementById('smartfill-modal-status');

      function cleanup() { const el = document.getElementById('smartfill-modal-overlay'); if (el) el.remove(); }

      closeBtn.addEventListener('click', () => { cleanup(); resolve({ action: 'skip' }); });
      skipBtn.addEventListener('click', () => { cleanup(); resolve({ action: 'skip' }); });
      submitBtn.addEventListener('click', () => {
        const val = input.value || '';
        submitBtn.disabled = true;
        status.textContent = 'Polishing your answer...';
        resolve({ action: 'submit', roughAnswer: val, _statusEl: status, _submitBtn: submitBtn, _cleanup: cleanup });
      });
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>\"]/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;' }[c]));
  }

  async function processUnknownQueue(unknownFields) {
    for (const uf of unknownFields) {
      const el = document.querySelector(`[data-smartfill-id="${uf.elementId}"]`);
      if (!el) continue;
      try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch(e){}
      const prevOutline = el.style.outline;
      el.style.outline = '2px solid #6366f1';

      // check memory first
      const memResp = await sendMessageAsync({ action: 'FIND_MEMORY', fieldLabel: uf.label });
      if (memResp && memResp.success && memResp.match) {
        setNativeValue(el, memResp.match.polishedAnswer);
        el.style.outline = prevOutline;
        continue;
      }

      // ask user
      const modalResult = await injectAskModal(uf.label);
      if (modalResult.action === 'skip') {
        el.style.outline = prevOutline;
        continue;
      }

      // modal returned submit; we also received internal references for status control
      const statusEl = modalResult._statusEl || null;
      const submitBtn = modalResult._submitBtn || null;
      const cleanup = modalResult._cleanup || (()=>{});

      // call POLISH_ANSWER
      const polishResp = await sendMessageAsync({ action: 'POLISH_ANSWER', fieldLabel: uf.label, roughAnswer: modalResult.roughAnswer });
      if (!polishResp || !polishResp.success) {
        if (statusEl) statusEl.textContent = (polishResp && polishResp.error) ? polishResp.error : 'Error polishing answer.';
        if (submitBtn) submitBtn.disabled = false;
        // leave modal open for retry or allow user to close
        continue;
      }

      const polished = polishResp.polishedAnswer;
      setNativeValue(el, polished);
      // save to memory
      await sendMessageAsync({ action: 'SAVE_MEMORY', fieldLabel: uf.label, polishedAnswer: polished });
      cleanup();
      el.style.outline = prevOutline;
    }
  }

  // Listen for fill command from popup
  chrome.runtime.onMessage.addListener((msg, sender, resp) => {
    if (msg && msg.action === 'REQUEST_FIELDS') {
      (async () => {
      const fields = scanFields();
      console.log('SmartFill: requesting SMART_FILL for fields count=', fields.length);
      const r = await sendMessageAsync({ action: 'SMART_FILL', fields });
      console.log('SmartFill: SMART_FILL response:', r);
      if (!r || !r.success) { resp({ ok: false, error: r && r.error }); return; }
        const filledMap = r.filledMap || {};

        const knownFields = [];
        const unknownFields = [];
        fields.forEach((f) => {
          const answer = filledMap[f.elementId];
          const el = document.querySelector(`[data-smartfill-id="${f.elementId}"]`);
          if (!answer || answer === 'UNKNOWN') unknownFields.push({ elementId: f.elementId, label: f.label, element: el, type: f.type });
          else knownFields.push({ element: el, value: answer, field: f });
        });

        // apply known fields
        knownFields.forEach(k => {
          if (k.element) {
            console.log('SmartFill: filling element', k.field.elementId, 'label=', k.field.label, 'value=', String(k.value).slice(0,120));
            setNativeValue(k.element, k.value);
          }
        });

        // process unknowns one at a time
        await processUnknownQueue(unknownFields);

        resp({ ok: true, filled: true, map: filledMap });
      })();
      return true;
    }
  });
})();
