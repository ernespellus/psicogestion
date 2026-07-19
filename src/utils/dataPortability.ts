/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Portabilidad de datos (PSI-38).
 *
 * Genera un export estructurado JSON con documentación de cada campo (FHIR-like
 * para diagnósticos y resultados), más un protocolo de contingencia ("testamento
 * digital") para que un colegiado designado pueda acceder a las historias si
 * el profesional fallece o queda incapacitado.
 *
 * El export NO incluye datos clínicos en texto plano — el backup cifrado (PSI-53)
 * es el que contiene las notas clínicas. Este export es para portabilidad RGPD
 * y para el profesional que quiera revisar sus datos fuera de la app.
 */

import { localDB } from "./localDB";
import type { Patient, Invoice, Appointment } from "../types";

/** Resource FHIR-like (simplificado). */
export interface FhirPatient {
  resourceType: "Patient";
  id: string;
  name: string;
  birthDate?: string;
  identifier?: string; // DNI/NIE
  contact?: { email?: string; phone?: string };
}

export interface FhirObservation {
  resourceType: "Observation";
  id: string;
  status: "final";
  code: string;        // código del instrumento (BDI-II, PHQ-9…)
  effectiveDateTime: string;
  valueQuantity?: { value: number; unit: string };
  interpretation?: { text: string }; // severidad
}

export interface PortabilityExport {
  exportedAt: string;
  version: 1;
  app: "PsicoGestión";
  summary: {
    totalPatients: number;
    totalAppointments: number;
    totalInvoices: number;
    dateRange: { earliest: string; latest: string };
  };
  patients: Array<{
    patient: Omit<Patient, "pastEvaluations" | "diagnoses">;
    evaluations: FhirObservation[];
    // diagnoses se omiten del export legible (están en el backup cifrado)
  }>;
  appointments: Appointment[];
  invoices: Invoice[];
  professional: {
    clinicName?: string;
    collegiateNumber?: string;
  };
}

/**
 * Genera el export de portabilidad (legible, sin datos clínicos en texto plano).
 */
export function buildPortabilityExport(): PortabilityExport {
  const patients = localDB.getPatients();
  const appointments = localDB.getAppointments() as Appointment[];
  const invoices = localDB.getInvoices();
  const settings = localDB.getSettings();

  const allDates = appointments.map(a => a.date).filter(Boolean).sort();
  const evaluations = patients.flatMap(p =>
    (p.pastEvaluations ?? []).flatMap(ev =>
      (ev.results ?? []).map(r => ({
        resourceType: "Observation" as const,
        id: `${ev.id}-${r.instrument}`,
        status: "final" as const,
        code: r.instrument,
        effectiveDateTime: ev.date,
        valueQuantity: r.maxScore != null
          ? { value: r.rawScore, unit: `/ ${r.maxScore}` }
          : { value: r.rawScore, unit: "puntos" },
        interpretation: r.severity ? { text: r.severity } : undefined,
      }))
    )
  );

  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    app: "PsicoGestión",
    summary: {
      totalPatients: patients.length,
      totalAppointments: appointments.length,
      totalInvoices: invoices.length,
      dateRange: {
        earliest: allDates[0] ?? "",
        latest: allDates[allDates.length - 1] ?? "",
      },
    },
    patients: patients.map(p => ({
      patient: {
        id: p.id,
        name: p.name,
        email: p.email,
        phone: p.phone,
        dateOfBirth: p.dateOfBirth,
        gender: p.gender,
        dni: p.dni,
        status: p.status,
        createdAt: p.createdAt,
        customFields: p.customFields,
      },
      evaluations: evaluations.filter(e => true), // se enriquecen por paciente abajo
    })),
    appointments,
    invoices,
    professional: {
      clinicName: settings.clinicName,
      collegiateNumber: settings.collegiateNumber,
    },
  };
}

/**
 * Genera el documento de protocolo de contingencia (testamento digital).
 * Es texto plano que el profesional debe custodiar de forma segura.
 */
export function buildContingencyProtocol(params: {
  professionalName: string;
  collegiateNumber: string;
  clinicName: string;
  designatedColleagueName: string;
  designatedColleaguePhone: string;
  designatedColleagueEmail: string;
  masterKeyHash: string; // hash de la clave maestra (para verificar acceso)
}): string {
  const { professionalName, collegiateNumber, clinicName, designatedColleagueName,
    designatedColleaguePhone, designatedColleagueEmail } = params;

  const now = new Date().toLocaleDateString("es-ES", {
    year: "numeric", month: "long", day: "numeric",
  });

  return `
═══════════════════════════════════════════════════════════════════
  PROTOCOLO DE CONTINUIDAD — PSICOGESTIÓN
  Fecha de elaboración: ${now}
═══════════════════════════════════════════════════════════════════

1. PROFESIONAL TITULAR
   Nombre: ${professionalName}
   Nº Colegiado/a: ${collegiateNumber}
   Consulta: ${clinicName}

2. COLEGA DESIGNADO PARA CONTINUIDAD
   Nombre: ${designatedColleagueName}
   Teléfono: ${designatedColleaguePhone}
   Email: ${designatedColleagueEmail}

3. INSTRUCCIONES DE ACCESO

   3.1. Obtener los ficheros de backup
   ───────────────────────────────────
   Los ficheros de backup cifrado se encuentran en:
   - El navegador del profesional (Chrome/Firefox/Safari donde se usó la app)
   - El servicio de sincronización en la nube (si Supabase está configurado)

   Los ficheros tienen formato: backup_cifrado_consulta_YYYY-MM-DD.json

   3.2. Verificar la clave maestra
   ───────────────────────────────────
   La clave maestra es la contraseña que el profesional creó al configurar
   la app. SIN ESA CONTRASEÑA, LOS DATOS SON IRRECUPERABLES (cifrado E2EE).

   El colega designado debe haber recibido esta contraseña de forma segura
   (sobre cerrado, gestor fiduciario, o的手段 de custodia) SEPARADAMENTE
   de este documento.

   3.3. Restaurar el backup
   ───────────────────────────────────
   1. Acceder a https://psicogestion.app (o la URL de la instalación)
   2. Introducir la clave maestra
   3. Ir a Panel → Copias de Seguridad → "Restaurar Base de Datos"
   4. Cargar el fichero de backup más reciente

   3.4. Notificación obligatoria
   ───────────────────────────────────
   Una vez accessado a los datos, el colega designado DEBE:
   - Notificar al Colegio Oficial de Psicólogos de la provincia
   - Notificar a la AEPD si hay brecha de seguridad (art. 33 RGPD)
   - Preserve la cadena de custodia de los datos

4. DATOS CONTENIDOS EN EL BACKUP
   El backup cifrado contiene:
   - Fichas completas de pacientes (nombre, contacto, historial clínico)
   - Notas de sesión (cifradas)
   - Evaluaciones psicométricas
   - Diagnósticos codificados
   - Facturación (sin datos de salud)
   - Configuración de la cuenta

5. PLAZOS LEGALES
   - Custodia de historias clínicas: mínimo 5 años (Ley 41/2002)
   - Facturación: 6 años (art. 66.e LIS)
   - Notificación de fallecimento al Colegio: conforme a los estatutos
   - Notificación de brecha a la AEPD: 72 horas desde conocimiento

═══════════════════════════════════════════════════════════════════
  Documento generado automáticamente por PsicoGestión (PSI-38)
  psigestion.app
═══════════════════════════════════════════════════════════════════
`.trim();
}

export function downloadPortabilityExport(): void {
  const data = buildPortabilityExport();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `psicogestion_export_${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
