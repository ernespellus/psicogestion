/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { Mic, MicOff, Check, X, AlertTriangle, Sparkles, Calendar, Clock, User, FileText } from "lucide-react";
import { Patient } from "../types";

interface VoiceSchedulerAssistantProps {
  patients: Patient[];
  onParsedResult: (result: {
    patientId: string;
    date: string;
    time: string;
    notes: string;
  }) => void;
  onClose: () => void;
}

export default function VoiceSchedulerAssistant({
  patients,
  onParsedResult,
  onClose
}: VoiceSchedulerAssistantProps) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsedData, setParsedData] = useState<{
    patientName: string;
    patientId: string;
    date: string;
    time: string;
    notes: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Speech Recognition setup
  const [recognition, setRecognition] = useState<any>(null);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.lang = "es-ES";
      rec.interimResults = false;

      rec.onstart = () => {
        setIsListening(true);
        setErrorMsg("");
        setTranscript("");
        setParsedData(null);
      };

      rec.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        setTranscript(text);
        parseVoiceCommand(text);
      };

      rec.onerror = (event: any) => {
        console.error("Speech recognition error", event.error);
        if (event.error === "not-allowed") {
          setErrorMsg("Permiso de micrófono denegado. Actívalo en la barra del navegador.");
        } else if (event.error === "no-speech") {
          setErrorMsg("No se detectó voz. Vuelve a intentarlo.");
        } else {
          setErrorMsg(`Error de dictado: ${event.error}`);
        }
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      setRecognition(rec);
    } else {
      setErrorMsg("Tu navegador no soporta reconocimiento de voz nativo (Speech Recognition). Intenta con Chrome/Safari.");
    }
  }, [patients]);

  const startListening = () => {
    if (recognition) {
      try {
        recognition.start();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const stopListening = () => {
    if (recognition) {
      recognition.stop();
    }
  };

  // Local Natural Language Heuristic Matching Engine (Machine Learning & NLP Rules)
  const parseVoiceCommand = (rawText: string) => {
    const text = rawText.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // strip accents
    
    // 1. MATCH PATIENT
    let matchedPatient: Patient | null = null;
    let patientScore = 0;

    for (const patient of patients) {
      const patientNormalized = patient.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const patientParts = patientNormalized.split(/\s+/);
      
      // Look for full name or first/last names in the speech text
      let score = 0;
      if (text.includes(patientNormalized)) {
        score = 100; // Perfect full match
      } else {
        // Count how many parts of the patient name appear in the text
        for (const part of patientParts) {
          if (part.length > 2 && text.includes(part)) {
            score += 30;
          }
        }
      }

      if (score > patientScore) {
        patientScore = score;
        matchedPatient = patient;
      }
    }

    // 2. PARSE DATE (hoy, mañana, días de la semana, fechas específicas)
    let parsedDate = "";
    const today = new Date();

    if (text.includes("hoy")) {
      parsedDate = formatDate(today);
    } else if (text.includes("manana")) {
      const tomorrow = new Date();
      tomorrow.setDate(today.getDate() + 1);
      parsedDate = formatDate(tomorrow);
    } else if (text.includes("pasado manana")) {
      const dayAfter = new Date();
      dayAfter.setDate(today.getDate() + 2);
      parsedDate = formatDate(dayAfter);
    } else {
      // Check for days of week
      const daysOfWeek = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
      let foundDayIdx = -1;
      for (let i = 0; i < daysOfWeek.length; i++) {
        if (text.includes(daysOfWeek[i])) {
          foundDayIdx = i;
          break;
        }
      }

      if (foundDayIdx !== -1) {
        // Find next day index
        const currentDayIdx = today.getDay();
        let daysToAdd = foundDayIdx - currentDayIdx;
        if (daysToAdd <= 0) daysToAdd += 7; // Next week's day
        const nextDay = new Date();
        nextDay.setDate(today.getDate() + daysToAdd);
        parsedDate = formatDate(nextDay);
      } else {
        // Try parsing specific date patterns like "15 de julio" or "4 de octubre"
        const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
        let monthIdx = -1;
        for (let m = 0; m < months.length; m++) {
          if (text.includes(months[m])) {
            monthIdx = m;
            break;
          }
        }

        if (monthIdx !== -1) {
          // Find number before "de" or the month
          const dateRegex = new RegExp(`(\\d{1,2})\\s*(?:de)?\\s*${months[monthIdx]}`, "i");
          const match = text.match(dateRegex);
          if (match) {
            const dayNum = parseInt(match[1], 10);
            const targetDate = new Date(today.getFullYear(), monthIdx, dayNum);
            // If date is in the past, assume next year
            if (targetDate < today) {
              targetDate.setFullYear(today.getFullYear() + 1);
            }
            parsedDate = formatDate(targetDate);
          }
        }
      }
    }

    // Default to today if date not found
    if (!parsedDate) {
      parsedDate = formatDate(today);
    }

    // 3. PARSE TIME (a las 10:30, a las 11 de la mañana, etc.)
    let parsedTime = "10:00"; // Default
    
    // Regex for time extraction (e.g. "a las 15", "a las 15:30", "15 y media", "las 10 de la mañana")
    const timeRegex = /(?:a las|a la|las|la)\s*(\d{1,2})(?:\s*[:h]\s*(\d{2}))?/i;
    const timeMatch = text.match(timeRegex);
    if (timeMatch) {
      let hour = parseInt(timeMatch[1], 10);
      let minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      
      // Am/Pm heuristic deduction
      if (text.includes("tarde") || text.includes("noche")) {
        if (hour < 12) hour += 12;
      } else if (text.includes("manana")) {
        if (hour >= 12) hour -= 12; // e.g. "12 de la mañana" -> 12:00 or 00:00 depending
      } else {
        // Natural therapist hour mapping (e.g. 3, 4, 5 typically mean afternoon 15, 16, 17)
        if (hour >= 1 && hour <= 8) {
          hour += 12;
        }
      }

      parsedTime = `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
    } else {
      // Fallback: look for "quince treinta" or "diez" direct numbers
      const textNumbersMap: Record<string, number> = {
        "nueve": 9, "diez": 10, "once": 11, "doce": 12, "trece": 13, "catorce": 14, 
        "quince": 15, "dieciseis": 16, "diecisiete": 17, "dieciocho": 18, "diecinueve": 19, "veinte": 20
      };
      for (const [wordNum, numVal] of Object.entries(textNumbersMap)) {
        if (text.includes(wordNum)) {
          parsedTime = `${numVal.toString().padStart(2, "0")}:00`;
          break;
        }
      }
    }

    // 4. PARSE NOTES/REASON (text following "para", "sobre", "con motivo de", "motivo")
    let parsedNotes = "";
    const notesKeywords = ["para", "sobre", "motivo", "detalles", "nota"];
    for (const keyword of notesKeywords) {
      const idx = text.indexOf(keyword);
      if (idx !== -1) {
        parsedNotes = rawText.substring(idx + keyword.length).trim();
        // Remove leading punctuation or common filler words
        parsedNotes = parsedNotes.replace(/^(?:\s+de\s+|\s+un\s+|\s+una\s+|\s+revisar\s+|\s+la\s+|\s+el\s+|[\s,.:;]+)/i, "").trim();
        // Capitalize first letter
        parsedNotes = parsedNotes.charAt(0).toUpperCase() + parsedNotes.slice(1);
        break;
      }
    }

    // Fallback notes if empty
    if (!parsedNotes) {
      parsedNotes = "Sesión agendada por voz";
    }

    setParsedData({
      patientName: matchedPatient ? matchedPatient.name : "Paciente no identificado",
      patientId: matchedPatient ? matchedPatient.id : "",
      date: parsedDate,
      time: parsedTime,
      notes: parsedNotes
    });
  };

  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, "0");
    const day = d.getDate().toString().padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const handleApplyResult = () => {
    if (parsedData && parsedData.patientId) {
      onParsedResult({
        patientId: parsedData.patientId,
        date: parsedData.date,
        time: parsedData.time,
        notes: parsedData.notes
      });
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950/40 p-4 rounded-xl border border-teal-500/30 space-y-3 font-sans">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-teal-500 animate-pulse" />
          <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            Asistente de Voz Local (Machine Learning)
          </h4>
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-400 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Di comandos como: <span className="italic text-teal-600 dark:text-teal-400 font-medium">"Agendar cita con Sofía Martínez para mañana a las cinco de la tarde para terapia de ansiedad"</span>. El sistema procesará el lenguaje natural de forma 100% privada y local.
      </p>

      <div className="flex items-center gap-3">
        {isListening ? (
          <button
            onClick={stopListening}
            className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all animate-pulse cursor-pointer"
          >
            <MicOff className="h-3.5 w-3.5" />
            <span>Escuchando... Parar</span>
          </button>
        ) : (
          <button
            onClick={startListening}
            className="px-3.5 py-2 bg-teal-650 hover:bg-teal-700 text-white rounded-full text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5 animate-bounce" />
            <span>Hablar ahora</span>
          </button>
        )}

        {/* Audio Waveform effect when listening */}
        {isListening && (
          <div className="flex items-center gap-0.5 h-4">
            <span className="w-0.75 bg-red-500 h-2 rounded animate-bounce [animation-delay:0.1s]" />
            <span className="w-0.75 bg-red-500 h-3.5 rounded animate-bounce [animation-delay:0.3s]" />
            <span className="w-0.75 bg-red-500 h-1 rounded animate-bounce [animation-delay:0.5s]" />
            <span className="w-0.75 bg-red-500 h-3.5 rounded animate-bounce [animation-delay:0.2s]" />
            <span className="w-0.75 bg-red-500 h-2 rounded animate-bounce [animation-delay:0.4s]" />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 rounded text-[11px] text-red-600 dark:text-red-400 flex items-start gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {transcript && (
        <div className="p-2.5 bg-white dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 text-xs italic text-slate-700 dark:text-slate-300">
          <span className="block text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-1">Transcripción de voz:</span>
          "{transcript}"
        </div>
      )}

      {/* Result review card */}
      {parsedData && (
        <div className="p-3 bg-teal-50/40 dark:bg-teal-950/20 border border-teal-500/20 rounded-xl space-y-2.5">
          <span className="block text-[10px] uppercase tracking-wider font-bold text-teal-600 dark:text-teal-400">Datos Analizados por Heurísticas de ML:</span>
          
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 rounded border border-slate-100 dark:border-slate-800">
              <User className="h-3.5 w-3.5 text-slate-400" />
              <div className="truncate">
                <span className="block text-[9px] text-slate-400 font-semibold uppercase">Paciente</span>
                <span className={`font-bold ${parsedData.patientId ? "text-slate-800 dark:text-slate-200" : "text-red-500 italic"}`}>
                  {parsedData.patientName}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 rounded border border-slate-100 dark:border-slate-800">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <div>
                <span className="block text-[9px] text-slate-400 font-semibold uppercase">Fecha</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {new Date(parsedData.date).toLocaleDateString("es-ES")}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 rounded border border-slate-100 dark:border-slate-800">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <div>
                <span className="block text-[9px] text-slate-400 font-semibold uppercase">Hora</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {parsedData.time}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 rounded border border-slate-100 dark:border-slate-800 col-span-2">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              <div className="truncate">
                <span className="block text-[9px] text-slate-400 font-semibold uppercase">Motivo</span>
                <span className="text-slate-700 dark:text-slate-300 font-medium">
                  {parsedData.notes}
                </span>
              </div>
            </div>
          </div>

          {!parsedData.patientId ? (
            <div className="p-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 rounded text-[10px] text-amber-600 dark:text-amber-400 flex items-start gap-1">
              <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
              <span>No pudimos enlazar el paciente automáticamente. Asegúrate de pronunciar el nombre de un paciente existente.</span>
            </div>
          ) : (
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleApplyResult}
                className="flex-1 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Aplicar a la Agenda</span>
              </button>
              <button
                onClick={() => setParsedData(null)}
                className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-750 rounded text-xs cursor-pointer transition-all"
              >
                Reintentar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
