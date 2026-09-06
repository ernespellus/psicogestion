/**
 * Catálogo de cadenas en español (castellano).
 * Todas las cadenas de la interfaz que no sean datos dinámicos
 * se extraen del código y se pusieron aquí.
 *
 * Formato: clave: valor
 * Las claves se usan en el código con t('clave').
 *
 * TODO: rellenar conforme se necesiten en cada pantalla.
 */
export const CATALOGO_ES = {
  // General
  'app.nombre': 'Psicogestión',
  'app tagline': 'Tu práctica, en calma',

  // Navegación
  'nav.pacientes': 'Pacientes',
  'nav.agenda': 'Agenda',
  'nav.facturacion': 'Facturación',
  'nav.ajustes': 'Ajustes',

  // Pacientes
  'pacientes.titulo': 'Pacientes',
  'pacientes.vacio.frase': 'Todavía no hay pacientes',
  'pacientes.vacio.explicacion':
    'Da de alta al primero con el formulario de arriba. Solo tú verás los pacientes que tengas asignados.',
  'pacientes.nuevo': 'Nuevo paciente',
  'pacientes.creando': 'Creando…',
  'pacientes.crear': 'Crear paciente',
  'pacientes.un_paciente': '1 paciente a tu cargo',
  'pacientes.n_pacientes': '{count} pacientes a tu cargo',

  // Login
  'login.titulo': 'Iniciar sesión',
  'login.entrando': 'Entrando…',
  'login.entrar': 'Entrar',

  // Formularios
  'form.correo': 'Correo',
  'form.contrasena': 'Contraseña',
  'form.nombre': 'Nombre',
  'form.apellidos': 'Apellidos',
  'form.error.correo_invalido': 'Introduce un correo válido',
  'form.error.contrasena_requerida': 'Introduce tu contraseña',
  'form.error.contrasena_larga': 'La contraseña es demasiado larga',
  'form.error.nombre_requerido': 'Introduce el nombre',
  'form.error.nombre_largo': 'El nombre es demasiado largo',
  'form.error.apellidos_requeridos': 'Introduce los apellidos',
  'form.error.apellidos_largos': 'Los apellidos son demasiado largos',

  // Estados
  'estado.error.generico': 'Algo salió mal',
  'estado.cargando': 'Cargando…',

  // Agenda
  'agenda.titulo': 'Agenda',
  'agenda.disponible': 'Módulo en construcción',

  // Facturación
  'facturacion.titulo': 'Facturación',
  'facturacion.disponible': 'Módulo en construcción',

  // Ajustes
  'ajustes.titulo': 'Ajustes',
  'ajustes.disponible': 'Módulo en construcción',

  // Armazón / saludo
  'armazon.sin_perfil': 'Sin perfil',
  'armazon.rol_sin_asignar': 'Perfil sin asignar',
} as const;

export type ClaveCatálogo = keyof typeof CATALOGO_ES;
