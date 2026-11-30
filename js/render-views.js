(function () {
  'use strict';
  const H = (window.HAISHOKU = window.HAISHOKU || {});
  const {
    clamp,
    rgbToCmyk,
    relativeLuminance,
    contrastRatio,
    bestInkForBg
  } = H;
  /* =========================================================================
     8. APPLICATION STATE & DOM REFERENCES
     ========================================================================= */
  const state = {
    inputText: 'Terracotta',
    parsed: null,
    sizeFilter: 'auto',      // 'auto' | '2' | '3' | '4'
    anchorMode: 'wada',      // 'wada' | 'exact'
    activeView: 'swatches',  // 'swatches' | 'proportion' | 'editorial'
    roleOffset: 0,           // rotates proportion/editorial color roles
    rankedResults: [],
    altIndex: 0,             // 0 = #1 single best combination
    autocompleteItems: [],
    autocompleteActiveIdx: -1
  };
  
  const els = {
    colorInput: document.getElementById('colorInput'),
    nativeColorPicker: document.getElementById('nativeColorPicker'),
    liveSwatchBg: document.getElementById('liveSwatchBg'),
    clearBtn: document.getElementById('clearBtn'),
    randomBtn: document.getElementById('randomBtn'),
    parseStatus: document.getElementById('parseStatus'),
    autocompleteList: document.getElementById('autocompleteList'),
    resultCard: document.getElementById('resultCard'),
    comboNumber: document.getElementById('comboNumber'),
    harmonyBadge: document.getElementById('harmonyBadge'),
    harmonySubtitle: document.getElementById('harmonySubtitle'),
    bridgeInputDot: document.getElementById('bridgeInputDot'),
    bridgeWadaDot: document.getElementById('bridgeWadaDot'),
    bridgeLabel: document.getElementById('bridgeLabel'),
    bridgeMetrics: document.getElementById('bridgeMetrics'),
    rotateRolesBtn: document.getElementById('rotateRolesBtn'),
    viewSwatches: document.getElementById('viewSwatches'),
    viewProportion: document.getElementById('viewProportion'),
    viewEditorial: document.getElementById('viewEditorial'),
    swatchGrid: document.getElementById('swatchGrid'),
    proportionCanvas: document.getElementById('proportionCanvas'),
    proportionLegend: document.getElementById('proportionLegend'),
    editorialMockup: document.getElementById('editorialMockup'),
    wcagPreviewChip: document.getElementById('wcagPreviewChip'),
    wcagBadge: document.getElementById('wcagBadge'),
    wcagDetails: document.getElementById('wcagDetails'),
    copyCssBtn: document.getElementById('copyCssBtn'),
    copyTailwindBtn: document.getElementById('copyTailwindBtn'),
    copyJsonBtn: document.getElementById('copyJsonBtn'),
    copyShareBtn: document.getElementById('copyShareBtn'),
    engineAccordion: document.getElementById('engineAccordion'),
    engineBreakdownBody: document.getElementById('engineBreakdownBody'),
    nextAltBtn: document.getElementById('nextAltBtn'),
    nextAltLabel: document.getElementById('nextAltLabel'),
    openTheoryBtn: document.getElementById('openTheoryBtn'),
    closeTheoryBtn: document.getElementById('closeTheoryBtn'),
    theoryModal: document.getElementById('theoryModal'),
    toast: document.getElementById('toast'),
    toastDot: document.getElementById('toastDot'),
    toastText: document.getElementById('toastText')
  };
  
  /* =========================================================================
     9. CLIPBOARD & TOAST HELPERS (Iframe-safe, zero alert())
     ========================================================================= */
  let toastTimer = null;
  function showToast(message, swatchHex = null) {
    els.toastText.textContent = message;
    if (swatchHex) {
      els.toastDot.style.backgroundColor = swatchHex;
      els.toastDot.classList.remove('hidden');
    } else {
      els.toastDot.classList.add('hidden');
    }
    els.toast.classList.remove('opacity-0', 'translate-y-2');
    els.toast.classList.add('opacity-100', 'translate-y-0');
  
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('opacity-100', 'translate-y-0');
      els.toast.classList.add('opacity-0', 'translate-y-2');
    }, 2100);
  }
  
  function fallbackCopy(text, feedbackMessage, swatchHex = null) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        showToast(feedbackMessage, swatchHex);
        return;
      }
    } catch (err) {
      // Ignore and show fallback message
    }
    showToast('Copy unavailable in this browser');
  }
  
  function copyToClipboard(text, feedbackMessage, swatchHex = null) {
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(feedbackMessage, swatchHex))
        .catch(() => fallbackCopy(text, feedbackMessage, swatchHex));
      return;
    }
    fallbackCopy(text, feedbackMessage, swatchHex);
  }
  
  /* =========================================================================
     10. EFFECTIVE SWATCHES BUILDER (Authentic Wada vs Exact Input Mode)
     ========================================================================= */
  function getCurrentResult() {
    if (!state.rankedResults.length) return null;
    return state.rankedResults[state.altIndex] || state.rankedResults[0];
  }
  
  function getEffectiveSwatches(result) {
    const { combo, anchorIndex } = result;
    return combo.swatches.map((sw, idx) => {
      const isAnchor = idx === anchorIndex;
      if (isAnchor && state.anchorMode === 'exact' && state.parsed) {
        const cmyk = rgbToCmyk(...state.parsed.rgb);
        return {
          ...sw,
          displayHex: state.parsed.hex,
          displayRgb: state.parsed.rgb,
          displayEn: state.parsed.sourceLabel,
          displayJp: `Near ${sw.jp}`,
          displayReading: sw.reading,
          displayCmyk: `C${cmyk[0]} M${cmyk[1]} Y${cmyk[2]} K${cmyk[3]}`,
          isAnchor: true,
          isExactOverride: true
        };
      }
      return {
        ...sw,
        displayHex: sw.hex,
        displayRgb: sw.rgb,
        displayEn: sw.en,
        displayJp: sw.jp,
        displayReading: sw.reading,
        displayCmyk: sw.cmykStr,
        isAnchor,
        isExactOverride: false
      };
    });
  }
  
  /* =========================================================================
     11. RENDERING FUNCTIONS
     ========================================================================= */
  function renderControls() {
    document.querySelectorAll('.size-pill').forEach(btn => {
      const active = btn.dataset.size === state.sizeFilter;
      btn.classList.toggle('bg-paper', active);
      btn.classList.toggle('text-sumi', active);
      btn.classList.toggle('shadow-sm', active);
      btn.classList.toggle('text-ink', !active);
      btn.classList.toggle('hover:text-sumi', !active);
      btn.setAttribute('aria-checked', String(active));
    });
  
    document.querySelectorAll('.anchor-pill').forEach(btn => {
      const active = btn.dataset.anchor === state.anchorMode;
      btn.classList.toggle('bg-paper', active);
      btn.classList.toggle('text-sumi', active);
      btn.classList.toggle('shadow-sm', active);
      btn.classList.toggle('text-ink', !active);
      btn.classList.toggle('hover:text-sumi', !active);
      btn.setAttribute('aria-checked', String(active));
    });
  
    document.querySelectorAll('.view-tab').forEach(tab => {
      const active = tab.dataset.view === state.activeView;
      tab.classList.toggle('bg-sumi', active);
      tab.classList.toggle('text-washi', active);
      tab.classList.toggle('text-ink', !active);
      tab.classList.toggle('hover:bg-washi', !active);
      tab.classList.toggle('hover:text-sumi', !active);
      tab.setAttribute('aria-selected', String(active));
    });
  
    // Show Rotate Roles button on Proportion & Editorial views
    els.rotateRolesBtn.classList.toggle('hidden', state.activeView === 'swatches');
  
    els.viewSwatches.classList.toggle('hidden', state.activeView !== 'swatches');
    els.viewProportion.classList.toggle('hidden', state.activeView !== 'proportion');
    els.viewEditorial.classList.toggle('hidden', state.activeView !== 'editorial');
  }
  
  function renderSwatchesView(swatches) {
    const count = swatches.length;
    const gridCols = count === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : count === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 sm:grid-cols-4';
  
    els.swatchGrid.className = `grid gap-3.5 sm:gap-4 ${gridCols}`;
    els.swatchGrid.innerHTML = swatches.map(sw => {
      const inkColor = bestInkForBg(sw.displayHex);
      const badgeHtml = sw.isAnchor
        ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium tracking-wide uppercase backdrop-blur-sm" style="background:${inkColor === '#FAF9F6' ? 'rgba(255,255,255,0.2)' : 'rgba(28,27,25,0.12)'}; color:${inkColor};">${sw.isExactOverride ? 'Your Input' : 'Anchor'}</span>`
        : '';
  
      return `
        <button
          type="button"
          data-copy-hex="${sw.displayHex}"
          class="group text-left rounded-2xl overflow-hidden bg-washi/60 border border-hairline hover:border-sumi/35 transition-all focus:outline-none focus:ring-2 focus:ring-sumi/30 cursor-pointer flex flex-col"
          title="Click to copy ${sw.displayHex}"
        >
          <div class="wada-chip relative w-full h-36 sm:h-44 p-3 flex flex-col justify-between" style="background-color: ${sw.displayHex};">
            <div class="flex items-start justify-between gap-2">
              ${badgeHtml}
              <span class="touch-copy-badge ml-auto opacity-0 group-hover:opacity-100 transition-opacity px-2 py-0.5 rounded-md text-[10px] font-mono" style="background:${inkColor === '#FAF9F6' ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.55)'}; color:${inkColor};">Copy</span>
            </div>
            <div class="font-mono text-xs font-medium tracking-wide opacity-90" style="color: ${inkColor};">
              ${sw.displayHex}
            </div>
          </div>
          <div class="p-3 sm:p-3.5 flex-1 flex flex-col justify-between bg-paper">
            <div>
              <div class="text-xs sm:text-[13px] font-semibold text-sumi leading-snug">${sw.displayEn}</div>
              <div class="font-serif text-[12px] text-ink mt-0.5 leading-snug">
                ${sw.displayJp} <span class="text-[10px] opacity-75">(${sw.displayReading})</span>
              </div>
            </div>
            <div class="mt-2.5 pt-2 border-t border-hairline/70 flex items-center justify-between gap-1 font-mono text-[10px] text-ink/90">
              <span>${sw.displayCmyk}</span>
              <span class="opacity-60">#${String(sw.id).padStart(3, '0')}</span>
            </div>
          </div>
        </button>
      `;
    }).join('');
  
    // Attach click-to-copy listeners
    els.swatchGrid.querySelectorAll('[data-copy-hex]').forEach(btn => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.copyHex;
        copyToClipboard(hex, `Copied ${hex}`, hex);
      });
    });
  }
  Object.assign(H, {
    state,
    els,
    showToast,
    copyToClipboard,
    getCurrentResult,
    getEffectiveSwatches,
    renderControls,
    renderSwatchesView
  });
})();
