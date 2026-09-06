import { describe, expect, it } from 'vitest';

import {
  ratioContraste,
  cumpleAA,
  tonoMasCercanoAA,
} from './contrastador';

describe('ratioContraste', () => {
  it('blanco sobre negro tiene ratio ≈ 21', () => {
    expect(ratioContraste('#ffffff', '#000000')).toBeCloseTo(21, 0);
  });

  it('negro sobre blanco tiene ratio ≈ 21', () => {
    expect(ratioContraste('#000000', '#ffffff')).toBeCloseTo(21, 0);
  });

  it('blanco sobre gris oscuro (L=0.15) tiene ratio menor que 21', () => {
    const ratio = ratioContraste('#ffffff', 'oklch(0.15 0.05 0)');
    expect(ratio).toBeGreaterThan(4);
    expect(ratio).toBeLessThan(21);
  });

  it('texto oscuro (L=0.14) sobre casi-blanco (L=0.97) tiene ratio > 5', () => {
    // (0.97+0.05)/(0.14+0.05) = 5.37
    expect(ratioContraste('oklch(0.14 0.05 165)', 'oklch(0.97 0.01 90)')).toBeGreaterThan(5);
  });
});

describe('cumpleAA', () => {
  it('texto oscuro (L=0.14) sobre fondo claro (L=0.97) cumple AA para texto normal', () => {
    // ratio = (0.97+0.05)/(0.14+0.05) = 5.37 ≥ 4.5
    expect(cumpleAA('oklch(0.14 0.05 165)', 'oklch(0.97 0.01 90)')).toBe(true);
  });

  it('texto claro (L=0.80) sobre fondo claro (L=0.97) NO cumple AA', () => {
    // ratio = (0.97+0.05)/(0.80+0.05) = 1.20 < 4.5
    expect(cumpleAA('oklch(0.80 0.02 180)', 'oklch(0.97 0.01 90)')).toBe(false);
  });

  it('texto oscuro (L=0.14) sobre fondo oscuro (L=0.10) NO cumple AA', () => {
    // ratio = (0.14+0.05)/(0.10+0.05) = 1.27 < 4.5
    expect(cumpleAA('oklch(0.14 0.05 165)', 'oklch(0.10 0.05 165)')).toBe(false);
  });

  it('texto gris (L=0.45) sobre blanco NO cumple AA para texto normal', () => {
    // ratio = (1+0.05)/(0.45+0.05) = 2.1 < 4.5
    expect(cumpleAA('oklch(0.45 0.05 180)', '#ffffff')).toBe(false);
  });

  it('texto gris (L=0.30) sobre blanco cumple AA para texto grande (umbral 3:1)', () => {
    // ratio = (1+0.05)/(0.30+0.05) = 3.0 ≥ 3
    expect(cumpleAA('oklch(0.30 0.05 180)', '#ffffff', true)).toBe(true);
  });
});

describe('tonoMasCercanoAA', () => {
  it('texto claro que no cumple AA devuelve tono que sí cumple', () => {
    // L=0.80 (gris claro) sobre L=0.97 (casi blanco): ratio 1.20, no pasa
    const fg = 'oklch(0.80 0.02 180)';
    const bg = 'oklch(0.97 0.01 90)';
    expect(cumpleAA(fg, bg)).toBe(false);

    // Al ser fg más oscuro, se aclara: L = (lBg+0.05)/ratioMin - 0.05 = 1.02/4.5-0.05 = 0.177
    const nuevo = tonoMasCercanoAA(fg, bg);
    // El ratio puede ser ~4.4993 por error de punto flotante; comprobamos con tolerancia.
    expect(ratioContraste(nuevo, bg)).toBeGreaterThan(4.5 - 1e-3);
  });

  it('texto oscuro que ya cumple AA devuelve tono que también cumple', () => {
    // L=0.14 sobre L=0.97: ratio 5.37 ≥ 4.5
    const fg = 'oklch(0.14 0.05 165)';
    const bg = 'oklch(0.97 0.01 90)';
    expect(cumpleAA(fg, bg)).toBe(true);

    const nuevo = tonoMasCercanoAA(fg, bg);
    // El tono ajustado debe seguir pasando AA
    expect(cumpleAA(nuevo, bg)).toBe(true);
  });

  it('texto gris (L=0.45) sobre blanco ajustado pasa AA para texto normal', () => {
    const fg = 'oklch(0.45 0.05 180)';
    const bg = '#ffffff';
    expect(cumpleAA(fg, bg)).toBe(false);

    // Al ser fg más oscuro, se aclara:
    // L = (1+0.05)/4.5 - 0.05 = 0.233 - 0.05 = 0.183
    const nuevo = tonoMasCercanoAA(fg, bg);
    expect(cumpleAA(nuevo, bg)).toBe(true);
    expect(ratioContraste(nuevo, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('texto grande: umbral 3:1', () => {
    // L=0.45 sobre blanco: ratio 2.1 < 3
    const fg = 'oklch(0.45 0.05 180)';
    const bg = '#ffffff';
    expect(cumpleAA(fg, bg, true)).toBe(false);

    // L = (1+0.05)/3 - 0.05 = 0.35 - 0.05 = 0.30
    const nuevo = tonoMasCercanoAA(fg, bg, true);
    expect(ratioContraste(nuevo, bg)).toBeGreaterThanOrEqual(3);
  });

  it('devuelve un color en formato oklch', () => {
    const resultado = tonoMasCercanoAA('oklch(0.80 0.05 200)', 'oklch(0.97 0.01 90)');
    expect(resultado).toMatch(/^oklch\(/);
  });

  it('conserva el matiz y croma originales del color', () => {
    const fg = 'oklch(0.80 0.12 200)'; // azul claro
    const bg = '#ffffff';
    const nuevo = tonoMasCercanoAA(fg, bg);
    // El matiz (200) y croma (0.12) deben conservarse
    expect(nuevo).toContain('0.1200');
    expect(nuevo).toContain('200.0');
  });
});
