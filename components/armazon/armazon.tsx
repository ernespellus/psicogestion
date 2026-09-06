import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { exigirSesion } from '@/lib/supabase/sesion';

import { ArmazonCliente } from './armazon-cliente';
import { nombrarRol } from './modulos';

function franjaDelDia(hora: number) {
  if (hora < 6) return 'Buenas noches';
  if (hora < 14) return 'Buenos días';
  if (hora < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Zona de carga mientras se resuelve la sesión. */
function ArmazonSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <span className="text-muted-foreground text-sm">Cargando…</span>
    </div>
  );
}

/**
 * Componente de servidor: resuelve sesión y perfil, y deja al cliente solo lo que
 * necesita estado (el cajón de navegación en móvil y la ruta activa).
 * El bloque de datos está envuelto en Suspense para permitir prerenderizado del resto.
 */
export async function Armazon({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ArmazonSkeleton />}>
      <ArmazonData>{children}</ArmazonData>
    </Suspense>
  );
}

async function ArmazonData({ children }: { children: ReactNode }) {
  const { supabase, usuario } = await exigirSesion();

  const { data: perfil, error } = await supabase
    .from('perfiles')
    .select('nombre_completo, rol')
    .eq('id', usuario.id)
    .maybeSingle();

  if (error) {
    console.error('Armazon: fallo al cargar el perfil', error);
  }

  const nombreCompleto = perfil?.nombre_completo ?? usuario.email ?? 'Sin perfil';
  const ahora = new Date();
  const fecha = format(ahora, "EEEE, d 'de' MMMM 'de' yyyy", { locale: es });

  return (
    <ArmazonCliente
      nombreCompleto={nombreCompleto}
      rol={perfil ? nombrarRol(perfil.rol) : 'Perfil sin asignar'}
      saludo={`${franjaDelDia(ahora.getHours())}, ${nombreCompleto.split(' ')[0]}`}
      fecha={fecha.charAt(0).toUpperCase() + fecha.slice(1)}
    >
      {children}
    </ArmazonCliente>
  );
}
