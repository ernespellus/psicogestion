/**
 * Primitivas accesibles de UI — ADR-040.
 *
 * Cada primitiva es de cliente ("use client") y cumple WCAG 2.2 AA.
 * Se escriben una sola vez aquí y se reutilizan desde las pantallas.
 */
export { Dialogo } from './dialogo';
export { Menu } from './menu';
export { Pestanas } from './pestanas';
export { Desplegable } from './desplegable';
export { Emergente } from './emergente';
export { Casilla, GrupoCasillas } from './casilla';
