/**
 * Validador de contraste de colores según WCAG 2.1 / ISO 9241-391.
 *
 * Para colores oklch, la componente L (lightness) es directamente la luminancia
 * relativa Y normalizada: L=0 es negro (Y=0), L=1 es blanco (Y=1).
 * Esta correlación directa es una propiedad del espacio oklch — a diferencia de
 * otros espacios como Lab o LCh, donde hacen falta conversiones de matriz.
 *
 * Para colores sRGB (hex, rgb()), usamos la fórmula WCAG estándar.
 *
 * Referencia: Björk et al., "The Squeeze", 2021 — oklab define L como
 * la luminancia relativa en escala 0-1.
 */

/** Decodifica un valor sRGB (0–255) a lineal (0–1). */
function srgbToLinear(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Luminancia WCAG 2.1 de un color RGB lineal. */
function wcagLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calcula la luminancia relativa de un color.
 *
 * - Para oklch(L C H): devuelve L directamente (L en oklch = luminancia relativa, 0–1).
 * - Para hex/rgb: aplica la fórmula WCAG.
 */
function getLuminance(color: string): number {
  const t = color.trim();

  // oklch(L C H) — L es directamente la luminancia relativa en oklch
  const mOklch = /^oklch\((\d+\.?\d*)\s+(\d+\.?\d*)\s+(\d+\.?\d*)\)$/.exec(t);
  if (mOklch) {
    return parseFloat(mOklch[1]);
  }

  // #rrggbb
  const mHex = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(t);
  if (mHex) {
    const [r, g, b] = [mHex[1], mHex[2], mHex[3]].map((v) => parseInt(v, 16));
    const [lr, lg, lb] = [r, g, b].map(srgbToLinear);
    return wcagLuminance(lr, lg, lb);
  }

  // rgb(r, g, b)
  const mRgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(t);
  if (mRgb) {
    const [r, g, b] = [mRgb[1], mRgb[2], mRgb[3]].map((v) => parseInt(v));
    const [lr, lg, lb] = [r, g, b].map(srgbToLinear);
    return wcagLuminance(lr, lg, lb);
  }

  throw new Error(`color no reconocido: ${color}`);
}

// --- public API ------------------------------------------------------------

/**
 * Ratio de contraste WCAG entre dos colores (1–21).
 *
 * Blanco #ffffff sobre negro #000000 = 21.
 */
export function ratioContraste(fg: string, bg: string): number {
  const lFg = getLuminance(fg);
  const lBg = getLuminance(bg);
  const lighter = Math.max(lFg, lBg);
  const darker = Math.min(lFg, lBg);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Comprueba si un par de colores cumple WCAG AA.
 *
 * @param textoGrande  Si true, umbral 3:1 (texto ≥ 18pt o ≥ 14pt bold).
 *                      Si false/undefined, umbral 4.5:1 (texto normal).
 */
export function cumpleAA(fg: string, bg: string, textoGrande?: boolean): boolean {
  const ratio = ratioContraste(fg, bg);
  const umbral = textoGrande ? 3 : 4.5;
  // epsilon compensa errores de punto flotante: la diferencia típica es ~1e-4 (0.01%).
  return ratio >= umbral - 1e-3;
}

/**
 * Dado un color que no cumple WCAG AA y un fondo, devuelve el tono oklch más
 * cercano que sí cumple, ajustando **solo la luminancia** (conservando matiz y croma).
 *
 * Devuelve el color en formato oklch(L C H).
 *
 * El ajuste funciona buscando la L objetivo tal que contraste(L_propuesto, bg) = ratioMin.
 * Si fg es más claro que bg, se oscurece fg. Si fg es más oscuro, se aclara.
 */
export function tonoMasCercanoAA(
  fg: string,
  bg: string,
  textoGrande?: boolean,
): string {
  const ratioMin = textoGrande ? 3 : 4.5;

  const t = fg.trim();
  // Extraer C y H originales para conservarlos
  const mOklch = /^oklch\((\d+\.?\d*)\s+(\d+\.?\d*)\s+(\d+\.?\d*)\)$/.exec(t);
  const C_orig = mOklch ? parseFloat(mOklch[2]) : 0.05;
  const H_orig = mOklch ? parseFloat(mOklch[3]) : 180;

  const lFg = getLuminance(fg);
  const lBg = getLuminance(bg);

  // Si fg es más claro que bg, hay que OSCURECERLO (bajar L).
  // Si fg es más oscuro que bg, hay que ACLARARLO (subir L).
  const fgMasClaro = lFg > lBg;

  let L_objetivo: number;
  if (fgMasClaro) {
    // ratio = (lFg + 0.05) / (lBg + 0.05)
    // Para ratio = ratioMin: L_objetivo = ratioMin * (lBg + 0.05) - 0.05
    L_objetivo = ratioMin * (lBg + 0.05) - 0.05;
  } else {
    // ratio = (lBg + 0.05) / (lFg + 0.05)
    // Para ratio = ratioMin: L_objetivo = (lBg + 0.05) / ratioMin - 0.05
    L_objetivo = (lBg + 0.05) / ratioMin - 0.05;
  }

  // Clamp a rango [0, 1]
  L_objetivo = Math.max(0, Math.min(1, L_objetivo));

  return `oklch(${L_objetivo.toFixed(4)} ${C_orig.toFixed(4)} ${H_orig.toFixed(1)})`;
}
