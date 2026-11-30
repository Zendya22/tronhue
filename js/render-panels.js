(function () {
  'use strict';
  const H = (window.HAISHOKU = window.HAISHOKU || {});
  const {
    clamp,
    relativeLuminance,
    contrastRatio,
    bestInkForBg,
    state,
    els,
    copyToClipboard,
    getCurrentResult,
    getEffectiveSwatches,
    renderControls,
    renderSwatchesView
  } = H;
  function renderProportionView(swatches) {
    // Rotate color roles based on state.roleOffset
    const rotated = swatches.map((_, i) => swatches[(i + state.roleOffset) % swatches.length]);
    const ratios = rotated.length === 2
      ? [70, 30]
      : rotated.length === 3
        ? [60, 30, 10]
        : [55, 25, 12, 8];
  
    const roleLabels = rotated.length === 2
      ? ['Dominant Field', 'Counter Accent']
      : rotated.length === 3
        ? ['Dominant (60%)', 'Secondary (30%)', 'Accent · Han-eri (10%)']
        : ['Dominant (55%)', 'Secondary (25%)', 'Support (12%)', 'Accent (8%)'];
  
    els.proportionCanvas.innerHTML = rotated.map((sw, i) => {
      const pct = ratios[i];
      const ink = bestInkForBg(sw.displayHex);
      return `
        <button
          type="button"
          data-copy-hex="${sw.displayHex}"
          style="flex-grow: ${pct}; flex-basis: 0%; background-color: ${sw.displayHex}; color: ${ink};"
          class="prop-segment relative p-3 sm:p-4 text-left transition-all duration-300 hover:brightness-[1.03] cursor-pointer min-h-[44px]"
          title="Click to copy ${sw.displayHex}"
        >
          <span class="font-mono text-xs sm:text-sm font-semibold opacity-90 shrink-0">${pct}%</span>
          <div class="prop-mobile-meta">
            <span class="text-[11px] font-medium truncate opacity-90">${sw.displayEn}</span>
            <span class="font-mono text-[10px] opacity-75 shrink-0">${sw.displayHex}</span>
          </div>
          <div class="hidden sm:block overflow-hidden">
            <div class="text-[11px] font-medium truncate opacity-90">${sw.displayEn}</div>
            <div class="font-mono text-[10px] opacity-75">${sw.displayHex}</div>
          </div>
        </button>
      `;
    }).join('');
  
    els.proportionLegend.innerHTML = rotated.map((sw, i) => `
      <div class="flex items-center gap-2 p-2 rounded-xl bg-washi/70 border border-hairline/70">
        <span class="w-4 h-4 rounded-md shrink-0 border border-black/10" style="background:${sw.displayHex}"></span>
        <div class="min-w-0">
          <div class="text-[10px] uppercase tracking-wider text-ink truncate">${roleLabels[i]}</div>
          <div class="text-[11px] font-medium text-sumi truncate">${sw.displayEn}</div>
        </div>
      </div>
    `).join('');
  
    els.proportionCanvas.querySelectorAll('[data-copy-hex]').forEach(btn => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.copyHex;
        copyToClipboard(hex, `Copied ${hex}`, hex);
      });
    });
  }
  
  function renderEditorialView(swatches, result) {
    const rotated = swatches.map((_, i) => swatches[(i + state.roleOffset) % swatches.length]);
    const bg = rotated[0];
    const accent = rotated[1] || rotated[0];
    const secondary = rotated[2] || rotated[1] || rotated[0];
    const extra = rotated[3] || accent;
  
    // Choose most accessible text color on `bg`: either a palette color if contrast >= 4.5, else calibrated ink
    let textHex = bestInkForBg(bg.displayHex);
    let textSourceNote = 'Auto Ink';
    for (const sw of rotated.slice(1)) {
      if (contrastRatio(bg.displayRgb, sw.displayRgb) >= 4.5) {
        textHex = sw.displayHex;
        textSourceNote = sw.displayEn;
        break;
      }
    }
  
    const btnInk = bestInkForBg(accent.displayHex);
    const badgeInk = bestInkForBg(secondary.displayHex);
  
    els.editorialMockup.style.backgroundColor = bg.displayHex;
    els.editorialMockup.style.color = textHex;
  
    els.editorialMockup.innerHTML = `
      <div class="p-6 sm:p-8 flex flex-col justify-between min-h-[270px] relative">
        <div class="flex items-center justify-between gap-3">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium tracking-wide" style="background-color: ${secondary.displayHex}; color: ${badgeInk};">
            <span>配色 No. ${result.combo.num}</span>
            <span>·</span>
            <span>${result.combo.meta.fullJp}</span>
          </span>
          <span class="font-mono text-[10px] opacity-75">Text: ${textSourceNote}</span>
        </div>
  
        <div class="my-6 max-w-md">
          <p class="text-[11px] uppercase tracking-[0.18em] opacity-75 mb-2">Exhibition · Tokyo 1934</p>
          <h3 class="font-serif text-2xl sm:text-3xl font-semibold leading-tight tracking-tight">
            Harmony is discovered through the quiet balance of proportion.
          </h3>
          <p class="text-xs sm:text-sm opacity-85 mt-3 leading-relaxed">
            Previewing <strong>${bg.displayEn}</strong> as your editorial surface paired with <strong>${accent.displayEn}</strong>${rotated[2] ? ` and <strong>${secondary.displayEn}</strong>` : ''}.
          </p>
        </div>
  
        <div class="flex items-center justify-between gap-3 flex-wrap pt-4" style="border-top: 1px solid ${textHex}24;">
          <div class="flex items-center gap-2">
            <span class="px-4 py-2 rounded-xl text-xs font-medium shadow-sm" style="background-color: ${accent.displayHex}; color: ${btnInk};">
              Primary Action
            </span>
            <span class="px-3 py-2 rounded-xl text-xs font-medium" style="border: 1px solid ${extra.displayHex}; color: ${textHex};">
              Specimen
            </span>
          </div>
          <div class="flex items-center gap-1.5">
            ${rotated.map(sw => `<span class="w-4 h-4 rounded-full border border-black/15" style="background:${sw.displayHex}" title="${sw.displayEn}"></span>`).join('')}
          </div>
        </div>
      </div>
    `;
  }
  
  function renderAccessibilityStrip(swatches) {
    let bestPair = { fg: swatches[0], bg: swatches[1] || swatches[0], ratio: 1 };
    for (let i = 0; i < swatches.length; i++) {
      for (let j = i + 1; j < swatches.length; j++) {
        const ratio = contrastRatio(swatches[i].displayRgb, swatches[j].displayRgb);
        if (ratio > bestPair.ratio) {
          // Prefer lighter color as background for editorial readability
          const l1 = relativeLuminance(swatches[i].displayRgb);
          const l2 = relativeLuminance(swatches[j].displayRgb);
          bestPair = l1 >= l2
            ? { bg: swatches[i], fg: swatches[j], ratio }
            : { bg: swatches[j], fg: swatches[i], ratio };
        }
      }
    }
  
    const r = bestPair.ratio;
    let level = 'Decorative';
    let badgeClass = 'bg-hairline text-sumi';
    if (r >= 7.0) {
      level = 'WCAG AAA';
      badgeClass = 'bg-emerald-800 text-white';
    } else if (r >= 4.5) {
      level = 'WCAG AA';
      badgeClass = 'bg-sumi text-washi';
    } else if (r >= 3.0) {
      level = 'AA Large';
      badgeClass = 'bg-amber-800 text-white';
    }
  
    els.wcagPreviewChip.style.backgroundColor = bestPair.bg.displayHex;
    els.wcagPreviewChip.style.color = bestPair.fg.displayHex;
    els.wcagBadge.textContent = level;
    els.wcagBadge.className = `px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold ${badgeClass}`;
    els.wcagDetails.textContent = `${r.toFixed(2)}:1 · ${bestPair.fg.displayHex} on ${bestPair.bg.displayHex}`;
  }
  
  function renderEngineBreakdown(result, parsed) {
    const { combo, anchorSwatch, deltaE, proximityScore, harmonyScore, compositeScore } = result;
    const meta = combo.meta;
    const lab = parsed.lab;
  
    els.engineBreakdownBody.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
        <div class="p-3 rounded-xl bg-washi/80 border border-hairline/80">
          <div class="text-[10px] uppercase tracking-wider text-ink/80">Input Color (CIELAB)</div>
          <div class="font-mono text-sumi font-medium mt-1">${parsed.hex}</div>
          <div class="mt-0.5 font-mono text-[10px] text-ink">
          L* ${lab.L.toFixed(1)} · a* ${lab.a.toFixed(1)} · b* ${lab.b.toFixed(1)}
          </div>
        </div>
        <div class="p-3 rounded-xl bg-washi/80 border border-hairline/80">
          <div class="text-[10px] uppercase tracking-wider text-ink/80">Matched Wada Swatch</div>
          <div class="text-sumi font-medium mt-1">${anchorSwatch.en} <span class="font-serif text-[11px]">(${anchorSwatch.jp})</span></div>
          <div class="font-mono text-[10px] text-ink mt-0.5">
            ID #${String(anchorSwatch.id).padStart(3, '0')} · ${anchorSwatch.cmykStr} · ΔE₀₀ ${deltaE.toFixed(2)}
          </div>
        </div>
        <div class="p-3 rounded-xl bg-washi/80 border border-hairline/80">
          <div class="text-[10px] uppercase tracking-wider text-ink/80">Wada Composition</div>
          <div class="text-sumi font-medium mt-1">${meta.fullEn} (${meta.fullJp})</div>
          <div class="font-mono text-[10px] text-ink mt-0.5">
            ΔL* ${meta.lumSpread.toFixed(1)} · Hue Arc ${Math.round(meta.hueArc)}°
          </div>
        </div>
      </div>
  
      <div class="space-y-2 pt-1">
        <div>
          <div class="flex justify-between text-[11px] mb-1">
            <span class="text-sumi font-medium">Perceptual Anchor Proximity (78% weight)</span>
            <span class="font-mono text-sumi">${proximityScore.toFixed(1)} / 100</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-hairline overflow-hidden">
            <div class="h-full rounded-full bg-sumi" style="width: ${clamp(proximityScore, 4, 100)}%"></div>
          </div>
        </div>
        <div>
          <div class="flex justify-between text-[11px] mb-1">
            <span class="text-sumi font-medium">Wada Tonal Balance &amp; Contrast (22% weight)</span>
            <span class="font-mono text-sumi">${harmonyScore.toFixed(1)} / 100</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-hairline overflow-hidden">
            <div class="h-full rounded-full bg-seal" style="width: ${clamp(harmonyScore, 4, 100)}%"></div>
          </div>
        </div>
        <div class="pt-1 flex items-center justify-between text-[11px] border-t border-hairline/70">
          <span class="text-ink">Composite Engine Score (Rank #${state.altIndex + 1})</span>
          <span class="font-mono font-semibold text-sumi">${compositeScore.toFixed(1)} pts</span>
        </div>
      </div>
  
      <p class="text-[11px] text-ink/90 leading-relaxed">
        <strong>CMYK-to-sRGB Calibration Note:</strong> Sanzo Wada's 1933–34 <em>Haishoku Soukan</em> used hand-painted matte paper chips, later documented as Japanese process CMYK in Seigensha's 2010 edition. Each swatch above pairs the exact printed Book CMYK recipe with a perceptually calibrated sRGB equivalent for digital displays.
      </p>
    `;
  }
  
  function renderResult() {
    const result = getCurrentResult();
    if (!result || !state.parsed) return;
  
    const { combo, anchorSwatch, deltaE } = result;
    const swatches = getEffectiveSwatches(result);
  
    // Header metadata
    els.comboNumber.textContent = `No. ${combo.num}`;
    els.harmonyBadge.textContent = `${combo.meta.primaryEn} · ${combo.meta.primaryJp}`;
    els.harmonySubtitle.textContent = `${combo.meta.fullEn} (${combo.meta.fullJp}) · ${combo.size}-Color Plate`;
  
    // Perceptual Match Bridge
    const matchPct = Math.round(clamp(100 - deltaE * 2.1, 35, 100));
    els.bridgeInputDot.style.backgroundColor = state.parsed.hex;
    els.bridgeWadaDot.style.backgroundColor = anchorSwatch.hex;
    if (deltaE < 0.8) {
      els.bridgeLabel.textContent = `Exact: ${anchorSwatch.en}`;
      els.bridgeMetrics.textContent = `100% match · ΔE₀₀ 0.0`;
    } else {
      els.bridgeLabel.textContent = `→ ${anchorSwatch.en}`;
      els.bridgeMetrics.textContent = `${matchPct}% match · ΔE₀₀ ${deltaE.toFixed(1)}`;
    }
  
    // Views
    renderControls();
    renderSwatchesView(swatches);
    renderProportionView(swatches);
    renderEditorialView(swatches, result);
    renderAccessibilityStrip(swatches);
    renderEngineBreakdown(result, state.parsed);
  
    // Alternative Cycler (cap at top 6 refined alternatives so UX stays calm)
    const altCap = Math.min(6, state.rankedResults.length);
    if (altCap > 1) {
      els.nextAltBtn.classList.remove('hidden');
      els.nextAltLabel.textContent = `Next Best Alternative (${state.altIndex + 1}/${altCap})`;
    } else {
      els.nextAltBtn.classList.add('hidden');
    }
  
    if (typeof H.syncUrlState === 'function') {
      H.syncUrlState();
    }
  }
  Object.assign(H, {
    renderProportionView,
    renderEditorialView,
    renderResult
  });
})();
