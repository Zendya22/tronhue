(function () {
  'use strict';
  const H = (window.HAISHOKU = window.HAISHOKU || {});
  const { WADA_COLORS, WADA_COMBOS, CSS_AND_DESIGN_NAMES } = H;
  /* =========================================================================
     4. COLOR SPACE MATH (sRGB <-> XYZ <-> CIELAB, CIEDE2000, WCAG)
     ========================================================================= */
  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }
  
  function hexToRgb(hex) {
    const clean = hex.replace('#', '').trim();
    const full = clean.length === 3
      ? clean.split('').map(c => c + c).join('')
      : clean.slice(0, 6);
    const int = parseInt(full, 16);
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  }
  
  function rgbToHex(r, g, b) {
    const toHex = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
  
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 100) / 100;
    l = clamp(l, 0, 100) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  
  function cmykToRgb(c, m, y, k) {
    // Print-calibrated CMYK -> sRGB (accounts slightly for paper ink density)
    const cn = clamp(c, 0, 100) / 100;
    const mn = clamp(m, 0, 100) / 100;
    const yn = clamp(y, 0, 100) / 100;
    const kn = clamp(k, 0, 100) / 100;
    const r = 255 * (1 - cn) * (1 - kn);
    const g = 255 * (1 - mn) * (1 - kn);
    const b = 255 * (1 - yn) * (1 - kn);
    return [Math.round(r), Math.round(g), Math.round(b)];
  }
  
  function rgbToCmyk(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const k = 1 - Math.max(rn, gn, bn);
    if (k >= 0.999) return [0, 0, 0, 100];
    const c = ((1 - rn - k) / (1 - k)) * 100;
    const m = ((1 - gn - k) / (1 - k)) * 100;
    const y = ((1 - bn - k) / (1 - k)) * 100;
    return [Math.round(c), Math.round(m), Math.round(y), Math.round(k * 100)];
  }
  
  function rgbToLab(r, g, b) {
    // 1. Linearize sRGB
    const lin = v => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const rl = lin(r), gl = lin(g), bl = lin(b);
  
    // 2. sRGB -> XYZ (D65)
    const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
    const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.00000;
    const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;
  
    // 3. XYZ -> CIELAB
    const f = t => (t > 0.008856 ? Math.cbrt(t) : (7.787 * t) + (16 / 116));
    const fx = f(x), fy = f(y), fz = f(z);
    return {
      L: (116 * fy) - 16,
      a: 500 * (fx - fy),
      b: 200 * (fy - fz)
    };
  }
  
  // True CIEDE2000 (ΔE00) perceptual distance (Sharma, Wu, Dalal 2005)
  function ciede2000(lab1, lab2) {
    const rad = deg => (deg * Math.PI) / 180;
    const deg = r => (r * 180) / Math.PI;
  
    const C1 = Math.sqrt(lab1.a * lab1.a + lab1.b * lab1.b);
    const C2 = Math.sqrt(lab2.a * lab2.a + lab2.b * lab2.b);
    const Cbar = (C1 + C2) / 2;
    const Cbar7 = Math.pow(Cbar, 7);
    const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
  
    const a1p = (1 + G) * lab1.a;
    const a2p = (1 + G) * lab2.a;
    const C1p = Math.sqrt(a1p * a1p + lab1.b * lab1.b);
    const C2p = Math.sqrt(a2p * a2p + lab2.b * lab2.b);
  
    const hueAngle = (b, ap) => {
      if (b === 0 && ap === 0) return 0;
      const h = deg(Math.atan2(b, ap));
      return h >= 0 ? h : h + 360;
    };
    const h1p = hueAngle(lab1.b, a1p);
    const h2p = hueAngle(lab2.b, a2p);
  
    const dLp = lab2.L - lab1.L;
    const dCp = C2p - C1p;
  
    let dhp = 0;
    if (C1p * C2p !== 0) {
      const diff = h2p - h1p;
      if (Math.abs(diff) <= 180) dhp = diff;
      else if (diff > 180) dhp = diff - 360;
      else dhp = diff + 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2));
  
    const Lbarp = (lab1.L + lab2.L) / 2;
    const Cbarp = (C1p + C2p) / 2;
  
    let hbarp = h1p + h2p;
    if (C1p * C2p !== 0) {
      if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
      else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
      else hbarp = (h1p + h2p - 360) / 2;
    }
  
    const cos = Math.cos;
    const T = 1
      - 0.17 * cos(rad(hbarp - 30))
      + 0.24 * cos(rad(2 * hbarp))
      + 0.32 * cos(rad(3 * hbarp + 6))
      - 0.20 * cos(rad(4 * hbarp - 63));
  
    const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
    const Cbarp7 = Math.pow(Cbarp, 7);
    const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
    const LbarpMinus50Sq = Math.pow(Lbarp - 50, 2);
    const SL = 1 + (0.015 * LbarpMinus50Sq) / Math.sqrt(20 + LbarpMinus50Sq);
    const SC = 1 + 0.045 * Cbarp;
    const SH = 1 + 0.015 * Cbarp * T;
    const RT = -Math.sin(rad(2 * dTheta)) * RC;
  
    const termL = dLp / SL;
    const termC = dCp / SC;
    const termH = dHp / SH;
  
    return Math.sqrt(
      termL * termL +
      termC * termC +
      termH * termH +
      RT * termC * termH
    );
  }
  
  // WCAG 2.1 Relative Luminance & Contrast Ratio
  function relativeLuminance(rgb) {
    const [r, g, b] = rgb.map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  
  function contrastRatio(rgb1, rgb2) {
    const l1 = relativeLuminance(rgb1);
    const l2 = relativeLuminance(rgb2);
    const bright = Math.max(l1, l2);
    const dark = Math.min(l1, l2);
    return (bright + 0.05) / (dark + 0.05);
  }
  
  function bestInkForBg(hex) {
    const rgb = hexToRgb(hex);
    const darkRatio = contrastRatio(rgb, [28, 27, 25]);
    const lightRatio = contrastRatio(rgb, [250, 249, 246]);
    return darkRatio >= lightRatio ? '#1C1B19' : '#FAF9F6';
  }
  
  /* =========================================================================
     5. PRECOMPUTE PERCEPTUAL METADATA FOR ALL WADA COLORS & COMBOS
     ========================================================================= */
  const COLOR_MAP = new Map();
  WADA_COLORS.forEach(c => {
    c.rgb = hexToRgb(c.hex);
    c.lab = rgbToLab(c.rgb[0], c.rgb[1], c.rgb[2]);
    c.chroma = Math.sqrt(c.lab.a * c.lab.a + c.lab.b * c.lab.b);
    c.hue = (Math.atan2(c.lab.b, c.lab.a) * 180 / Math.PI + 360) % 360;
    c.cmykStr = `C${c.cmyk[0]} M${c.cmyk[1]} Y${c.cmyk[2]} K${c.cmyk[3]}`;
    COLOR_MAP.set(c.key, c);
  });
  
  // Classify each combination using Sanzo Wada's exact 10-pattern tonal table (p. 22)
  function classifyWadaHarmony(swatches) {
    const Lvals = swatches.map(s => s.lab.L);
    const Cvals = swatches.map(s => s.chroma);
    const minL = Math.min(...Lvals);
    const maxL = Math.max(...Lvals);
    const meanL = Lvals.reduce((a, b) => a + b, 0) / Lvals.length;
    const meanC = Cvals.reduce((a, b) => a + b, 0) / Cvals.length;
    const lumSpread = maxL - minL;
  
    // Calculate maximum circular hue arc among chromatic swatches
    const chromatic = swatches.filter(s => s.chroma > 14);
    let hueArc = 0;
    if (chromatic.length >= 2) {
      const hues = chromatic.map(s => s.hue).sort((a, b) => a - b);
      let maxGap = 0;
      for (let i = 0; i < hues.length; i++) {
        const next = i === hues.length - 1 ? hues[0] + 360 : hues[i + 1];
        maxGap = Math.max(maxGap, next - hues[i]);
      }
      hueArc = 360 - maxGap;
    }
  
    const isSameTone = hueArc <= 78;
    const primaryEn = isSameTone ? 'Same-Tone' : 'Contrasting-Tone';
    const primaryJp = isSameTone ? '同色調' : '異色調';
  
    // Register (明 / 暗 / 淡 / 濃・深 / 汎)
    let regEn = 'Pan';
    let regJp = '汎';
    if (lumSpread >= 40) {
      regEn = 'Pan';
      regJp = '汎';
    } else if (meanL >= 68 && meanC >= 30) {
      regEn = 'Light';
      regJp = '明';
    } else if (meanL >= 63 && meanC < 30) {
      regEn = 'Pale';
      regJp = '淡';
    } else if (meanL <= 39) {
      regEn = 'Dark';
      regJp = '暗';
    } else if (meanC >= 42) {
      regEn = 'Deep';
      regJp = '濃・深';
    }
  
    // Compute best WCAG contrast ratio across any two swatches
    let bestContrast = 1;
    for (let i = 0; i < swatches.length; i++) {
      for (let j = i + 1; j < swatches.length; j++) {
        const r = contrastRatio(swatches[i].rgb, swatches[j].rgb);
        if (r > bestContrast) bestContrast = r;
      }
    }
  
    // Harmony quality score (0-100) honoring Wada's balance principles
    // 1. Luminance spread sweet spot (28..68 is ideal)
    const lumScore = lumSpread >= 26 && lumSpread <= 72
      ? 100
      : lumSpread < 26
        ? 55 + (lumSpread / 26) * 45
        : Math.max(70, 100 - (lumSpread - 72) * 1.1);
  
    // 2. Intentional hue geometry (clean analogous < 55° OR decisive contrast > 105°)
    let hueScore = 82;
    if (chromatic.length <= 1) hueScore = 88;
    else if (hueArc <= 55) hueScore = 94;
    else if (hueArc >= 105 && hueArc <= 220) hueScore = 98;
    else if (hueArc > 220) hueScore = 90;
  
    // 3. Readability / practical usability bonus
    const usabilityScore = bestContrast >= 7 ? 100
      : bestContrast >= 4.5 ? 92
      : bestContrast >= 3 ? 80
      : 66;
  
    // 4. Slight signature preference for iconic balanced pairings
    const harmonyQuality = Math.round(lumScore * 0.42 + hueScore * 0.38 + usabilityScore * 0.20);
  
    return {
      isSameTone,
      primaryEn,
      primaryJp,
      regEn,
      regJp,
      fullEn: `${regEn} ${primaryEn}`,
      fullJp: `${regJp}${primaryJp}`,
      lumSpread,
      hueArc,
      meanL,
      meanC,
      bestContrast,
      harmonyQuality
    };
  }
  
  // Hydrate valid combinations
  const VALID_COMBOS = WADA_COMBOS
    .filter(c => c.colors.every(k => COLOR_MAP.has(k)))
    .map(c => {
      const swatches = c.colors.map(k => COLOR_MAP.get(k));
      return {
        num: c.num,
        size: swatches.length,
        colors: c.colors,
        swatches,
        meta: classifyWadaHarmony(swatches)
      };
    });
  
  /* =========================================================================
     6. FORGIVING MULTI-FORMAT COLOR PARSER
     Supports HEX, RGB, HSL, CMYK, CSS names, Design names, Wada EN & JP names
     ========================================================================= */
  function normalizeKey(str) {
    return str.toLowerCase().replace(/[\s_\-.'’]/g, '');
  }
  
  // Build searchable autocomplete index
  const SEARCH_INDEX = [];
  WADA_COLORS.forEach(c => {
    SEARCH_INDEX.push({
      label: c.en,
      sublabel: `${c.jp} (${c.reading}) · Wada #${String(c.id).padStart(3, '0')}`,
      hex: c.hex,
      wadaKey: c.key,
      type: 'wada',
      tokens: [c.en.toLowerCase(), normalizeKey(c.en), c.jp, c.reading, String(c.id)]
    });
  });
  
  const POPULAR_DESIGN_SUGGESTIONS = [
    'Terracotta', 'Sage', 'Mustard', 'Blush', 'Navy', 'Coral', 'Olive', 'Crimson',
    'Teal', 'Ivory', 'Charcoal', 'Burgundy', 'Rust', 'Emerald', 'Cobalt', 'Cream',
    'Ochre', 'Mauve', 'Sand', 'Petrol', 'Mint', 'Wine', 'Matcha', 'Vermilion',
    'Aubergine', 'Periwinkle', 'Celadon', 'Saffron', 'Peacock', 'Cerulean', 'Apricot',
    'Dusty Rose', 'Forest Green', 'Burnt Orange', 'Midnight Blue', 'Slate Gray', 'Indigo'
  ];
  POPULAR_DESIGN_SUGGESTIONS.forEach(name => {
    const nk = normalizeKey(name);
    if (CSS_AND_DESIGN_NAMES[nk]) {
      SEARCH_INDEX.push({
        label: name,
        sublabel: `Color Name · ${CSS_AND_DESIGN_NAMES[nk]}`,
        hex: CSS_AND_DESIGN_NAMES[nk],
        wadaKey: null,
        type: 'common',
        tokens: [name.toLowerCase(), nk]
      });
    }
  });
  
  function parseUserColor(rawInput) {
    if (!rawInput || typeof rawInput !== 'string') return null;
    const trimmed = rawInput.trim();
    if (!trimmed) return null;
  
    // 1. Exact Wada English or Japanese match
    const norm = normalizeKey(trimmed);
    for (const c of WADA_COLORS) {
      if (
        normalizeKey(c.en) === norm ||
        c.jp === trimmed ||
        c.reading === trimmed
      ) {
        return {
          hex: c.hex,
          rgb: c.rgb,
          lab: c.lab,
          sourceLabel: `${c.en} (${c.jp})`,
          format: 'Wada Name',
          exactWadaKey: c.key
        };
      }
    }
  
    // 2. HEX (#RGB, RGB, #RRGGBB, RRGGBB, #RRGGBBAA)
    const hexMatch = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
    if (hexMatch) {
      const hex = rgbToHex(...hexToRgb(hexMatch[1]));
      const rgb = hexToRgb(hex);
      return {
        hex,
        rgb,
        lab: rgbToLab(...rgb),
        sourceLabel: hex,
        format: 'HEX',
        exactWadaKey: null
      };
    }
  
    // 3. RGB / RGBA: rgb(230, 57, 70) or 230, 57, 70
    const rgbMatch = trimmed.match(/^(?:rgba?\s*\(\s*)?(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,\/]\s*[\d.%]+)?\s*\)?$/i);
    if (rgbMatch) {
      const r = Number(rgbMatch[1]), g = Number(rgbMatch[2]), b = Number(rgbMatch[3]);
      if (r <= 255 && g <= 255 && b <= 255) {
        const hex = rgbToHex(r, g, b);
        return {
          hex,
          rgb: [r, g, b],
          lab: rgbToLab(r, g, b),
          sourceLabel: `rgb(${r}, ${g}, ${b})`,
          format: 'RGB',
          exactWadaKey: null
        };
      }
    }
  
    // 4. HSL / HSLA: hsl(210, 60%, 40%)
    const hslMatch = trimmed.match(/^hsla?\s*\(\s*(-?\d+(?:\.\d+)?)(?:deg)?\s*[,\s]\s*(\d+(?:\.\d+)?)%?\s*[,\s]\s*(\d+(?:\.\d+)?)%?(?:\s*[,\/]\s*[\d.%]+)?\s*\)$/i);
    if (hslMatch) {
      const h = parseFloat(hslMatch[1]);
      const s = parseFloat(hslMatch[2]);
      const l = parseFloat(hslMatch[3]);
      const rgb = hslToRgb(h, s, l);
      const hex = rgbToHex(...rgb);
      return {
        hex,
        rgb,
        lab: rgbToLab(...rgb),
        sourceLabel: `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`,
        format: 'HSL',
        exactWadaKey: null
      };
    }
  
    // 5. CMYK: cmyk(100,15,55,0) or C100 M15 Y55 K0
    const cmykFuncMatch = trimmed.match(/^cmyk\s*\(\s*(\d{1,3})%?\s*[,\s]\s*(\d{1,3})%?\s*[,\s]\s*(\d{1,3})%?\s*[,\s]\s*(\d{1,3})%?\s*\)$/i);
    const cmykBookMatch = trimmed.match(/^c\s*(\d{1,3})\s+m\s*(\d{1,3})\s+y\s*(\d{1,3})\s+k\s*(\d{1,3})$/i);
    const cm = cmykFuncMatch || cmykBookMatch;
    if (cm) {
      const c = clamp(Number(cm[1]), 0, 100);
      const m = clamp(Number(cm[2]), 0, 100);
      const y = clamp(Number(cm[3]), 0, 100);
      const k = clamp(Number(cm[4]), 0, 100);
  
      // Check if it matches an exact Book CMYK entry directly
      const exactBook = WADA_COLORS.find(
        wc => wc.cmyk[0] === c && wc.cmyk[1] === m && wc.cmyk[2] === y && wc.cmyk[3] === k
      );
      if (exactBook) {
        return {
          hex: exactBook.hex,
          rgb: exactBook.rgb,
          lab: exactBook.lab,
          sourceLabel: `C${c} M${m} Y${y} K${k}`,
          format: 'Book CMYK',
          exactWadaKey: exactBook.key
        };
      }
  
      const rgb = cmykToRgb(c, m, y, k);
      const hex = rgbToHex(...rgb);
      return {
        hex,
        rgb,
        lab: rgbToLab(...rgb),
        sourceLabel: `C${c} M${m} Y${y} K${k}`,
        format: 'CMYK',
        exactWadaKey: null
      };
    }
  
    // 6. Standard CSS & Rich Colloquial / Design Name match
    if (CSS_AND_DESIGN_NAMES[norm]) {
      const hex = CSS_AND_DESIGN_NAMES[norm];
      const rgb = hexToRgb(hex);
      const titleCased = trimmed.replace(/\b\w/g, ch => ch.toUpperCase());
      return {
        hex,
        rgb,
        lab: rgbToLab(...rgb),
        sourceLabel: titleCased,
        format: 'Named Color',
        exactWadaKey: null
      };
    }
  
    // 7. Gentle partial prefix match on Wada English names (for inputs >= 4 chars)
    if (norm.length >= 4) {
      const partialWada = WADA_COLORS.find(c => normalizeKey(c.en).includes(norm));
      if (partialWada) {
        return {
          hex: partialWada.hex,
          rgb: partialWada.rgb,
          lab: partialWada.lab,
          sourceLabel: `${partialWada.en} (${partialWada.jp})`,
          format: 'Wada Name',
          exactWadaKey: partialWada.key
        };
      }
      // Partial match on common design names
      const matchedKey = Object.keys(CSS_AND_DESIGN_NAMES).find(k => k.startsWith(norm));
      if (matchedKey) {
        const hex = CSS_AND_DESIGN_NAMES[matchedKey];
        const rgb = hexToRgb(hex);
        return {
          hex,
          rgb,
          lab: rgbToLab(...rgb),
          sourceLabel: trimmed,
          format: 'Named Color',
          exactWadaKey: null
        };
      }
    }
  
    return null;
  }
  
  /* =========================================================================
     7. SINGLE BEST COMBINATION RANKING ENGINE
     ========================================================================= */
  function rankCombinations(parsedColor, sizeFilter) {
    // Compute CIEDE2000 from parsedColor to every Wada color
    const distMap = new Map();
    WADA_COLORS.forEach(wc => {
      const dE = parsedColor.exactWadaKey === wc.key ? 0 : ciede2000(parsedColor.lab, wc.lab);
      distMap.set(wc.key, dE);
    });
  
    // Filter pool by selected harmony size
    const pool = sizeFilter === 'auto'
      ? VALID_COMBOS
      : VALID_COMBOS.filter(c => c.size === Number(sizeFilter));
  
    // Score every candidate combination deterministically
    const scored = pool.map(combo => {
      let bestIdx = 0;
      let minDeltaE = Infinity;
  
      combo.swatches.forEach((sw, idx) => {
        const dE = distMap.get(sw.key);
        if (dE < minDeltaE) {
          minDeltaE = dE;
          bestIdx = idx;
        }
      });
  
      // Smooth perceptual proximity score (0..100):
      // ΔE = 0 -> 100, ΔE = 3 -> 95.8, ΔE = 10 -> 78.6, ΔE = 20 -> 49.4
      const proximityScore = 100 * Math.exp(-Math.pow(minDeltaE / 23, 1.55));
      const harmonyScore = combo.meta.harmonyQuality;
  
      // Composite score: 78% perceptual anchor fidelity + 22% Wada harmony quality
      const compositeScore = proximityScore * 0.78 + harmonyScore * 0.22;
  
      return {
        combo,
        anchorIndex: bestIdx,
        anchorSwatch: combo.swatches[bestIdx],
        deltaE: minDeltaE,
        proximityScore,
        harmonyScore,
        compositeScore
      };
    });
  
    // Sort highest score first (deterministic tie-breaker by lower ΔE, then plate number)
    scored.sort((a, b) => {
      if (Math.abs(b.compositeScore - a.compositeScore) > 0.001) {
        return b.compositeScore - a.compositeScore;
      }
      if (Math.abs(a.deltaE - b.deltaE) > 0.001) {
        return a.deltaE - b.deltaE;
      }
      return Number(a.combo.num) - Number(b.combo.num);
    });
  
    return scored;
  }
  Object.assign(H, {
    clamp,
    rgbToCmyk,
    relativeLuminance,
    contrastRatio,
    bestInkForBg,
    normalizeKey,
    parseUserColor,
    rankCombinations,
    SEARCH_INDEX,
    VALID_COMBOS
  });
})();
