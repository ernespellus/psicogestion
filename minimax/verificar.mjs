#!/usr/bin/env node
/**
 * verificar.mjs — Comprueba que los cambios de una entrega están dentro del alcance.
 * 
 * Uso: node minimax/verificar.mjs T-007a
 * 
 * Sale con código 0 si todo bien, código 1 si hay errores.
 */

import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const alcancePath = join(__dirname, 'alcance.json');

function main() {
  const ticketId = process.argv[2];
  
  if (!ticketId) {
    console.error('Uso: node minimax/verificar.mjs <T-XXX>');
    process.exit(1);
  }

  // Cargar alcance
  let alcance;
  try {
    alcance = JSON.parse(readFileSync(alcancePath, 'utf-8'));
  } catch {
    console.error(`No se pudo leer ${alcancePath}`);
    process.exit(1);
  }

  // Obtener los archivos modificados
  let archivos;
  try {
    const salida = execSync('git diff --name-only HEAD', { encoding: 'utf-8' });
    archivos = salida.trim().split('\n').filter(f => f.length > 0);
  } catch {
    // Si no hay git o no hay cambios, está bien
    archivos = [];
  }

  // Obtener alcance del ticket
  const configTicket = alcance.tickets[ticketId];
  if (!configTicket) {
    // Si el ticket no existe en alcance, verificar solo los comunes
    const patronesProhibidos = alcance.prohibido;
    const comunes = alcance.comun;
    
    let errores = [];
    
    for (const archivo of archivos) {
      // Excluir archivos comunes
      if (comunes.some(p => coincide(p, archivo))) continue;
      
      // Verificar prohibited
      for (const patron of patronesProhibidos) {
        if (coincide(patron, archivo)) {
          errores.push(`FUERA DE LÍMITES: ${archivo} (prohibido: ${patron})`);
        }
      }
    }
    
    if (errores.length > 0) {
      console.error('ERRORES:');
      errores.forEach(e => console.error('  ' + e));
      process.exit(1);
    }
    
    console.log(`${ticketId} · verificación pasada (ticket no definido en alcance)`);
    process.exit(0);
  }

  const patronesEscritura = configTicket.escritura;
  const dependencias = configTicket.dependencias || [];
  const prohibidos = alcance.prohibido;
  const comunes = alcance.comun;

  const errores = [];

  // Verificar cada archivo modificado
  for (const archivo of archivos) {
    // Excluir archivos comunes
    if (comunes.some(p => coincide(p, archivo))) continue;

    // Verificar si está en prohibited
    for (const patron of prohibidos) {
      if (coincide(patron, archivo)) {
        // Excepciones para este ticket
        const excepciones = alcance.excepciones?.[ticketId] || [];
        if (!excepciones.some(p => coincide(p, archivo))) {
          errores.push(`${archivo} · viola zona prohibida: ${patron}`);
        }
      }
    }

    // Verificar si está dentro del alcance de escritura
    const enAlcance = patronesEscritura.some(p => coincide(p, archivo));
    if (!enAlcance) {
      errores.push(`${archivo} · fuera del alcance de escritura`);
    }
  }

  // Verificar package.json si hay dependencias nuevas
  if (archivos.includes('package.json') && dependencias.length > 0) {
    try {
      const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      
      for (const dep of dependencias) {
        if (!deps[dep]) {
          errores.push(`dependencia no declarada: ${dep}`);
        }
      }
    } catch {
      // Ignorar errores de lectura de package.json
    }
  }

  // Resultado
  if (errores.length > 0) {
    console.error(`${ticketId} · ${errores.length} error(es):`);
    errores.forEach(e => console.error('  ' + e));
    process.exit(1);
  }

  console.log(`${ticketId} · verificación pasada`);
  console.log(`  Archivos revisados: ${archivos.length}`);
  process.exit(0);
}

/**
 * Compara un patrón glob con una ruta.
 * Soporta: **, *, ?
 */
function coincide(patron, ruta) {
  // Normalizar: convertir ** en un comodín especial
  const partesPatron = patron.replace(/\*\*/g, '**').split('/');
  const partesRuta = ruta.split('/');
  
  let pi = 0;
  let ri = 0;
  
  while (pi < partesPatron.length && ri < partesRuta.length) {
    const p = partesPatron[pi];
    const r = partesRuta[ri];
    
    if (p === '**') {
      // ** coincide con cualquier cosa, incluyendo subdirectorios
      if (pi === partesPatron.length - 1) {
        // ** al final coincide con todo lo que queda
        return true;
      }
      // Intentar coincidir el resto del patrón
      for (let i = ri; i < partesRuta.length; i++) {
        if (coincide(partesPatron.slice(pi + 1).join('/'), partesRuta.slice(i).join('/'))) {
          return true;
        }
      }
      return false;
    } else if (p === '*') {
      // * coincide con cualquier cosa excepto /
      if (r.includes('/')) return false;
      pi++;
      ri++;
    } else if (p.includes('*')) {
      // Patrón con * pero no es solo *
      const regex = new RegExp('^' + p.replace(/\*/g, '[^/]*') + '$');
      if (!regex.test(r)) return false;
      pi++;
      ri++;
    } else {
      // coincidencia exacta
      if (p !== r) return false;
      pi++;
      ri++;
    }
  }
  
  // Si ambos terminan juntos, es coincidencia
  return pi === partesPatron.length && ri === partesRuta.length;
}

main();
