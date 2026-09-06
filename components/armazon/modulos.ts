import {
  CalendarDays,
  Settings2,
  Users,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';

export type Modulo = {
  etiqueta: string;
  href: string;
  icono: LucideIcon;
  /** Falso mientras el ticket que construye el módulo no esté integrado. */
  disponible: boolean;
};

/**
 * Los cuatro módulos activos del prototipo tras el ADR-050.
 * Los que aún no tienen ticket integrado se pintan apagados y sin enlace.
 */
export const MODULOS: Modulo[] = [
  { etiqueta: 'Agenda', href: '/agenda', icono: CalendarDays, disponible: false },
  { etiqueta: 'Pacientes', href: '/pacientes', icono: Users, disponible: true },
  { etiqueta: 'Facturación', href: '/facturacion', icono: WalletCards, disponible: false },
  { etiqueta: 'Ajustes', href: '/ajustes', icono: Settings2, disponible: false },
];

const NOMBRES_DE_ROL: Record<string, string> = {
  administrador: 'Administrador',
  profesional_sanitario: 'Profesional sanitario',
  tecnico_administrativo: 'Técnico administrativo',
};

export function nombrarRol(rol: string) {
  return NOMBRES_DE_ROL[rol] ?? rol;
}

/** Iniciales para el avatar: «Ana Silva Ruiz» → «AS». */
export function iniciales(nombreCompleto: string) {
  return nombreCompleto
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('');
}
