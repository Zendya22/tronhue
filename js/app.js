(function () {
  'use strict';
  const H = (window.HAISHOKU = window.HAISHOKU || {});
  const {
    WADA_COLORS,
    SEARCH_INDEX,
    normalizeKey,
    parseUserColor,
    rankCombinations,
    state,
    els,
    copyToClipboard,
    getCurrentResult,
    getEffectiveSwatches,
    renderControls,
    renderProportionView,
    renderEditorialView,
    renderResult
  } = H;
  /* =========================================================================
     12. ENGINE PIPELINE EXECUTION
     ========================================================================= */
  function runEngine(rawValue, options = {}) {
    const { syncInput = false } = options;
    state.inputText = rawValue;
  
    if (syncInput) {
      els.colorInput.value = rawValue;
    }
    els.clearBtn.classList.toggle('hidden', !rawValue.trim());
  
    const parsed = parseUserColor(rawValue);
    if (!parsed) {
      if (!rawValue.trim()) {
        els.parseStatus.textContent = 'Enter a HEX, RGB, HSL, CMYK value, or any English/Japanese color name.';
      } else {
        els.parseStatus.textContent = `Keep typing — unrecognized color "${rawValue.trim()}". Try a HEX code or pick from suggestions.`;
      }
      return;
    }
  
    state.parsed = parsed;
    state.altIndex = 0;
    state.roleOffset = 0;
  
    // Sync live swatch & native color picker
    els.liveSwatchBg.style.backgroundColor = parsed.hex;
    els.nativeColorPicker.value = parsed.hex;
  
    // Subtle status echo
    els.parseStatus.innerHTML = `Interpreted <span class="font-medium text-sumi">${parsed.sourceLabel}</span> <span class="font-mono text-[11px] opacity-80">(${parsed.hex})</span> · ${parsed.format}`;
  
    // Rank combinations and render the #1 single best combination
    state.rankedResults = rankCombinations(parsed, state.sizeFilter);
    renderResult();
  }
  
  /* =========================================================================
     13. AUTOCOMPLETE DROPDOWN
     ========================================================================= */
  function updateAutocomplete(query) {
    const q = query.trim();
    if (!q || q.startsWith('#') || /^(rgb|hsl|cmyk)\(/i.test(q)) {
      closeAutocomplete();
      return;
    }
    const norm = normalizeKey(q);
    const lower = q.toLowerCase();
  
    const matches = SEARCH_INDEX
      .filter(item => item.tokens.some(t => t.includes(lower) || t.includes(norm)))
      .sort((a, b) => {
        // Prioritize startsWith matches and Wada colors
        const aStarts = a.label.toLowerCase().startsWith(lower) ? 0 : 1;
        const bStarts = b.label.toLowerCase().startsWith(lower) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        if (a.type !== b.type) return a.type === 'wada' ? -1 : 1;
        return a.label.localeCompare(b.label);
      })
      .slice(0, 7);
  
    if (!matches.length) {
      closeAutocomplete();
      return;
    }
  
    state.autocompleteItems = matches;
    state.autocompleteActiveIdx = -1;
  
    els.autocompleteList.innerHTML = matches.map((item, idx) => `
      <li
        role="option"
        data-ac-idx="${idx}"
        class="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-washi cursor-pointer transition-colors"
      >
        <div class="flex items-center gap-3 min-w-0">
          <span class="w-5 h-5 rounded-md shrink-0 border border-black/10" style="background-color: ${item.hex};"></span>
          <div class="min-w-0">
            <div class="text-xs sm:text-[13px] font-medium text-sumi truncate">${item.label}</div>
            <div class="text-[11px] text-ink truncate">${item.sublabel}</div>
          </div>
        </div>
        <span class="font-mono text-[11px] text-ink/80 shrink-0">${item.hex}</span>
      </li>
    `).join('');
  
    els.autocompleteList.classList.remove('hidden');
  
    els.autocompleteList.querySelectorAll('[data-ac-idx]').forEach(li => {
      li.addEventListener('mousedown', e => {
        e.preventDefault(); // Prevent blur before selection
        const chosen = state.autocompleteItems[Number(li.dataset.acIdx)];
        if (chosen) {
          closeAutocomplete();
          runEngine(chosen.label, { syncInput: true });
        }
      });
    });
  }
  
  function highlightAutocomplete() {
    els.autocompleteList.querySelectorAll('[data-ac-idx]').forEach((li, idx) => {
      li.classList.toggle('bg-washi', idx === state.autocompleteActiveIdx);
    });
  }
  
  function closeAutocomplete() {
    state.autocompleteItems = [];
    state.autocompleteActiveIdx = -1;
    els.autocompleteList.classList.add('hidden');
    els.autocompleteList.innerHTML = '';
  }
  
  /* =========================================================================
     14. EXPORT FORMATTERS (CSS, Tailwind, JSON)
     ========================================================================= */
  function exportPalette(format) {
    const result = getCurrentResult();
    if (!result) return;
    const swatches = getEffectiveSwatches(result);
    const num = result.combo.num;
  
    if (format === 'css') {
      const lines = [
        `/* Haishoku — Sanzo Wada Vol. 1 · Combination No. ${num} (${result.combo.meta.fullEn}) */`,
        ':root {',
        ...swatches.map((s, i) => `  --wada-${num}-${i + 1}: ${s.displayHex}; /* ${s.displayEn} / ${s.displayJp} */`),
        '}'
      ];
      copyToClipboard(lines.join('\n'), `Copied CSS Variables (No. ${num})`);
    } else if (format === 'tailwind') {
      const entries = swatches.map((s, i) => {
        const slug = s.displayEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `tone-${i + 1}`;
        return `        '${slug}': '${s.displayHex}', // ${s.displayJp}`;
      });
      const snippet = `// Tailwind colors — Sanzo Wada Vol. 1 No. ${num}\ncolors: {\n  wada${num}: {\n${entries.join('\n')}\n  }\n}`;
      copyToClipboard(snippet, `Copied Tailwind Config (No. ${num})`);
    } else if (format === 'json') {
      const payload = {
        source: 'A Dictionary of Color Combinations Vol. 1 (Sanzo Wada, 1933-34)',
        combinationNumber: num,
        harmony: {
          classification: result.combo.meta.fullEn,
          japanese: result.combo.meta.fullJp
        },
        inputColor: state.parsed.hex,
        swatches: swatches.map(s => ({
          id: s.id,
          englishName: s.displayEn,
          japaneseName: s.displayJp,
          reading: s.displayReading,
          hex: s.displayHex,
          cmyk: s.displayCmyk,
          isAnchor: s.isAnchor
        }))
      };
      copyToClipboard(JSON.stringify(payload, null, 2), `Copied JSON (No. ${num})`);
    }
  }
  
  /* =========================================================================
     15. EVENT LISTENERS
     ========================================================================= */
  els.colorInput.addEventListener('input', e => {
    const val = e.target.value;
    updateAutocomplete(val);
    runEngine(val, { syncInput: false });
  });
  
  els.colorInput.addEventListener('keydown', e => {
    const isOpen = !els.autocompleteList.classList.contains('hidden');
    if (e.key === 'ArrowDown' && isOpen) {
      e.preventDefault();
      state.autocompleteActiveIdx = (state.autocompleteActiveIdx + 1) % state.autocompleteItems.length;
      highlightAutocomplete();
    } else if (e.key === 'ArrowUp' && isOpen) {
      e.preventDefault();
      state.autocompleteActiveIdx = (state.autocompleteActiveIdx - 1 + state.autocompleteItems.length) % state.autocompleteItems.length;
      highlightAutocomplete();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && state.autocompleteActiveIdx >= 0) {
        const chosen = state.autocompleteItems[state.autocompleteActiveIdx];
        closeAutocomplete();
        runEngine(chosen.label, { syncInput: true });
      } else {
        closeAutocomplete();
        runEngine(els.colorInput.value, { syncInput: false });
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        closeAutocomplete();
      } else {
        els.colorInput.value = '';
        els.clearBtn.classList.add('hidden');
        els.parseStatus.textContent = 'Enter a HEX, RGB, HSL, CMYK value, or any English/Japanese color name.';
      }
    }
  });
  
  els.colorInput.addEventListener('blur', () => {
    setTimeout(closeAutocomplete, 120);
  });
  
  els.nativeColorPicker.addEventListener('input', e => {
    closeAutocomplete();
    runEngine(e.target.value.toUpperCase(), { syncInput: true });
  });
  
  els.clearBtn.addEventListener('click', () => {
    closeAutocomplete();
    els.colorInput.value = '';
    els.clearBtn.classList.add('hidden');
    els.parseStatus.textContent = 'Enter a HEX, RGB, HSL, CMYK value, or any English/Japanese color name.';
    els.colorInput.focus();
  });
  
  els.randomBtn.addEventListener('click', () => {
    closeAutocomplete();
    const currentAnchor = getCurrentResult()?.anchorSwatch?.key;
    const candidates = WADA_COLORS.filter(c => c.key !== currentAnchor);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    runEngine(pick.en, { syncInput: true });
  });
  
  // Quick-try pills
  document.querySelectorAll('.quick-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      closeAutocomplete();
      runEngine(btn.dataset.quick, { syncInput: true });
    });
  });
  
  // Harmony Size Pills
  document.querySelectorAll('.size-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.sizeFilter = btn.dataset.size;
      state.altIndex = 0;
      state.roleOffset = 0;
      if (state.parsed) {
        state.rankedResults = rankCombinations(state.parsed, state.sizeFilter);
        renderResult();
      } else {
        renderControls();
      }
    });
  });
  
  // Anchor Swatch Mode Pills
  document.querySelectorAll('.anchor-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.anchorMode = btn.dataset.anchor;
      renderResult();
    });
  });
  
  // Inner View Tabs
  document.querySelectorAll('.view-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.activeView = tab.dataset.view;
      renderControls();
      syncUrlState();
    });
  });
  
  // Rotate Proportion / Editorial Roles
  els.rotateRolesBtn.addEventListener('click', () => {
    const result = getCurrentResult();
    if (!result) return;
    state.roleOffset = (state.roleOffset + 1) % result.combo.size;
    const swatches = getEffectiveSwatches(result);
    renderProportionView(swatches);
    renderEditorialView(swatches, result);
  });
  
  // Next Best Alternative Cycler
  els.nextAltBtn.addEventListener('click', () => {
    const altCap = Math.min(6, state.rankedResults.length);
    if (altCap <= 1) return;
    state.altIndex = (state.altIndex + 1) % altCap;
    state.roleOffset = 0;
    renderResult();
  });
  
  // Export Buttons
  els.copyCssBtn.addEventListener('click', () => exportPalette('css'));
  els.copyTailwindBtn.addEventListener('click', () => exportPalette('tailwind'));
  els.copyJsonBtn.addEventListener('click', () => exportPalette('json'));
  els.copyShareBtn.addEventListener('click', () => {
    syncUrlState();
    const result = getCurrentResult();
    const num = result ? ` (No. ${result.combo.num})` : '';
    copyToClipboard(window.location.href, `Copied shareable link${num}`, state.parsed?.hex || null);
  });
  
  // Accordion chevron rotation
  els.engineAccordion.addEventListener('toggle', () => {
    const chevron = els.engineAccordion.querySelector('.accordion-chevron');
    if (chevron) {
      chevron.style.transform = els.engineAccordion.open ? 'rotate(180deg)' : 'rotate(0deg)';
    }
  });
  
  // Theory Modal open/close
  function openModal() {
    els.theoryModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    els.theoryModal.classList.add('hidden');
    document.body.style.overflow = '';
  }
  els.openTheoryBtn.addEventListener('click', openModal);
  els.closeTheoryBtn.addEventListener('click', closeModal);
  els.theoryModal.addEventListener('click', e => {
    if (e.target === els.theoryModal) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !els.theoryModal.classList.contains('hidden')) {
      closeModal();
    }
  });
  
  /* =========================================================================
     16. URL STATE SYNC & INITIALIZATION
     ========================================================================= */
  function syncUrlState() {
    if (!window.history || !window.history.replaceState || !state.parsed) return;
    try {
      const params = new URLSearchParams();
      params.set('c', state.inputText.trim() || state.parsed.hex);
      if (state.sizeFilter !== 'auto') params.set('size', state.sizeFilter);
      if (state.anchorMode !== 'wada') params.set('mode', state.anchorMode);
      if (state.activeView !== 'swatches') params.set('view', state.activeView);
      if (state.altIndex > 0) params.set('alt', String(state.altIndex + 1));
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    } catch (err) {
      // Ignore URL sync errors in restricted contexts
    }
  }
  H.syncUrlState = syncUrlState;
  
  function initApp() {
    const params = new URLSearchParams(window.location.search);
    const qColor = params.get('c');
    const qSize = params.get('size');
    const qMode = params.get('mode');
    const qView = params.get('view');
    const qAlt = Number(params.get('alt'));
  
    if (['auto', '2', '3', '4'].includes(qSize)) state.sizeFilter = qSize;
    if (['wada', 'exact'].includes(qMode)) state.anchorMode = qMode;
    if (['swatches', 'proportion', 'editorial'].includes(qView)) state.activeView = qView;
  
    const initialColor = qColor && parseUserColor(qColor) ? qColor : 'Terracotta';
    runEngine(initialColor, { syncInput: true });
  
    if (Number.isInteger(qAlt) && qAlt >= 2 && qAlt <= Math.min(6, state.rankedResults.length)) {
      state.altIndex = qAlt - 1;
      renderResult();
    }
  }
  
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
