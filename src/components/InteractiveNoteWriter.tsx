/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { Sparkles, Brain, Cpu, Clock, CheckCircle, Mic, MicOff, Search, Book, HelpCircle, Plus, X, Tag, AlertTriangle, FileText, Loader, Hash } from "lucide-react";
import { localDB } from "../utils/localDB";
import { apiFetch } from "../lib/api";
import { structureNote } from "../lib/structureNoteApi";
import { getSoapTemplate } from "../utils/soapTemplate";
import { searchCIE11, CIE11Diagnosis, CIE11_DIAGNOSES } from "../utils/cie11";
import { getSnippetSuggestions, useSnippet, Snippet } from "../utils/snippets";

interface InteractiveNoteWriterProps {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  /** Si es false/undefined, el autocompletado IA se desactiva (RGPD: sin consentimiento no se envían notas a Gemini). */
  aiConsent?: boolean;
  /** ID del paciente (necesario para verificar aiProcessingConsent server-side en estructura SOAP). */
  patientId?: string;
}

export default function InteractiveNoteWriter({
  value,
  onChange,
  placeholder = "Escribe aquí...",
  className = "",
  id = "note-writer",
  aiConsent = false,
  patientId,
}: InteractiveNoteWriterProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  // Snippet suggestions (PSI-31): when last word starts with "/", show snippet triggers
  const [snippetSuggestions, setSnippetSuggestions] = useState<Snippet[]>([]);
  const [isStructuring, setIsStructuring] = useState(false);
  const [structureError, setStructureError] = useState("");
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [isAiMode, setIsAiMode] = useState(true); // Default to both ML & AI on
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Voice Dictation States
  const [isDictating, setIsDictating] = useState(false);
  const [dictationError, setDictationError] = useState("");
  const [recognition, setRecognition] = useState<any>(null);

  // CIE-11 Search States
  const [showCiePanel, setShowCiePanel] = useState(false);
  const [cieSearchQuery, setCieSearchQuery] = useState("");
  const [cieResults, setCieResults] = useState<CIE11Diagnosis[]>([]);

  // Parse the word under/before the cursor to generate autocomplete suggestions
  // AND snippet triggers (PSI-31): / triggers show snippet expansions
  useEffect(() => {
    if (!value) {
      setSuggestions([]);
      setSnippetSuggestions([]);
      return;
    }

    const cursorPosition = textareaRef.current?.selectionStart || value.length;
    const textBeforeCursor = value.substring(0, cursorPosition);

    // Split into words, filter out trailing whitespace
    const words = textBeforeCursor.trim().split(/\s+/);
    if (words.length === 0) {
      setSuggestions([]);
      setSnippetSuggestions([]);
      return;
    }

    const lastWord = words[words.length - 1] || "";
    const contextWord = words.length > 1 ? words[words.length - 2] : undefined;

    if (lastWord.startsWith("/")) {
      // Snippet trigger mode (PSI-31): show matching snippets, no vocabulary
      setSuggestions([]);
      setSnippetSuggestions(getSnippetSuggestions(lastWord));
    } else if (lastWord.length >= 2) {
      // Local adaptive dictionary search
      setSnippetSuggestions([]);
      const localSuggestions = localDB.getSuggestions(lastWord, contextWord);
      setSuggestions(localSuggestions);
    } else {
      setSuggestions([]);
      setSnippetSuggestions([]);
    }
  }, [value]);

  // Debounced Gemini Contextual AI Copilot suggestions.
  // Requiere consentimiento explícito del paciente (RGPD Art. 9):
  // sin aiConsent=true el texto de la nota nunca se envía a Gemini.
  useEffect(() => {
    if (!isAiMode || !aiConsent || !value || value.length < 15) {
      setAiSuggestions([]);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setAiLoading(true);
      try {
        const cursorPosition = textareaRef.current?.selectionStart || value.length;
        const currentText = value.substring(0, cursorPosition);
        const words = currentText.trim().split(/\s+/);
        const lastWord = words[words.length - 1] || "";

        const response = await apiFetch("/api/gemini/suggest-vocabulary", {
          method: "POST",
          body: JSON.stringify({ currentText, lastTypedWord: lastWord }),
        });
        const data = await response.json();
        if (data.suggestions) {
          // Filter out suggestions that are already empty or match existing
          setAiSuggestions(data.suggestions.slice(0, 5));
        }
      } catch (err) {
        console.error("Failed to fetch AI suggestions:", err);
      } finally {
        setAiLoading(false);
      }
    }, 1200); // 1.2 second pause in writing triggers Gemini AI suggestions

    return () => clearTimeout(delayDebounceFn);
  }, [value, isAiMode, aiConsent]);

  // Voice Recognition Initialization
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.lang = "es-ES";
      rec.interimResults = false;

      rec.onstart = () => {
        setIsDictating(true);
        setDictationError("");
      };

      rec.onresult = (event: any) => {
        const currentResultsIndex = event.resultIndex;
        const rawTranscript = event.results[currentResultsIndex][0].transcript;
        
        if (rawTranscript) {
          handleInsertDictationText(rawTranscript);
        }
      };

      rec.onerror = (event: any) => {
        console.error("Dictation error", event.error);
        if (event.error === "not-allowed") {
          setDictationError("Permiso de micrófono bloqueado. Habilítalo para dictar.");
        } else {
          setDictationError(`Error de dictado: ${event.error}`);
        }
        setIsDictating(false);
      };

      rec.onend = () => {
        setIsDictating(false);
      };

      setRecognition(rec);
    }
  }, [value]);

  // Live CIE-11 Search
  useEffect(() => {
    if (!cieSearchQuery) {
      // Show top 6 common diagnoses by default
      setCieResults(CIE11_DIAGNOSES.slice(0, 6));
      return;
    }
    const results = searchCIE11(cieSearchQuery);
    setCieResults(results);
  }, [cieSearchQuery]);

  const toggleDictation = () => {
    if (!recognition) {
      setDictationError("Tu navegador o dispositivo no soporta el dictado por voz integrado.");
      return;
    }

    if (isDictating) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch (err) {
        console.error("Speech recognition start failed:", err);
      }
    }
  };

  // Local ML NLP Rule Heuristics to clean up speech text and apply formatting
  const applyClinicalFormattingHeuristics = (text: string): string => {
    let formatted = text.trim();

    // 1. Convert verbal punctuation to actual symbols
    const punctuationMaps: { regex: RegExp; replacement: string }[] = [
      { regex: /\b(punto y aparte|nuevo parrafo|nueva linea)\b/gi, replacement: "\n\n" },
      { regex: /\b(punto y seguido|punto)\b/gi, replacement: "." },
      { regex: /\b(coma)\b/gi, replacement: "," },
      { regex: /\b(dos puntos)\b/gi, replacement: ":" },
      { regex: /\b(abrir parentesis)\b/gi, replacement: " (" },
      { regex: /\b(cerrar parentesis)\b/gi, replacement: ") " },
      { regex: /\b(interrogacion|signo de interrogacion)\b/gi, replacement: "?" },
    ];

    for (const map of punctuationMaps) {
      formatted = formatted.replace(map.regex, map.replacement);
    }

    // 2. Clean up spacing around punctuation (e.g., "word . another" -> "word. another")
    formatted = formatted
      .replace(/\s+\./g, ".")
      .replace(/\s+,/g, ",")
      .replace(/\s+:/g, ":")
      .replace(/\.\s*/g, ". ")
      .replace(/,\s*/g, ", ")
      .replace(/:\s*/g, ": ")
      .replace(/\n\s+/g, "\n");

    // 3. Capitalize first letter of sentences
    formatted = formatted.replace(/(?:\.|\n|^)\s*([a-z\u00E0-\u00FC])/g, (match, letter) => {
      return match.replace(letter, letter.toUpperCase());
    });

    return formatted;
  };

  const handleInsertDictationText = (rawSpeech: string) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    // Apply formatting
    const formattedSpeech = applyClinicalFormattingHeuristics(rawSpeech);

    const before = value.substring(0, start);
    const after = value.substring(end);

    // Add a space before if there's text and it doesn't end with a space or newline
    const separator = before.length > 0 && !before.endsWith(" ") && !before.endsWith("\n") ? " " : "";
    const newValue = before + separator + formattedSpeech + after;

    onChange(newValue);

    // Move cursor to end of inserted text
    const newCursorPos = start + separator.length + formattedSpeech.length;
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  /** Expand a snippet trigger into its full text (PSI-31). */
  const handleSnippetClick = (snippet: Snippet) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const selectionStart = textarea.selectionStart;
    const selectionEnd = textarea.selectionEnd;

    const textBeforeCursor = value.substring(0, selectionStart);
    const textAfterCursor = value.substring(selectionEnd);

    // Find the /trigger being typed (last word starting with /)
    const words = textBeforeCursor.split(/(\s+)/);
    let triggerWord = "";
    let triggerWordIndex = -1;
    for (let i = words.length - 1; i >= 0; i--) {
      if (words[i].trim().length > 0) {
        if (words[i].trim().startsWith("/")) {
          triggerWord = words[i].trim();
          triggerWordIndex = i;
        }
        break;
      }
    }

    if (triggerWordIndex < 0) return;

    // Replace the trigger with the expanded text
    words[triggerWordIndex] = snippet.expanded;
    const newTextBeforeCursor = words.join("");
    const newValue = newTextBeforeCursor + textAfterCursor;

    onChange(newValue);

    // Track usage for frequency sorting
    useSnippet(snippet.trigger);

    // Refocus and place cursor at end of expanded text
    setTimeout(() => {
      textarea.focus();
      const newPos = newTextBeforeCursor.length;
      textarea.setSelectionRange(newPos, newPos);
    }, 50);
  };

  const handleSuggestionClick = (suggestion: string) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const selectionStart = textarea.selectionStart;
    const selectionEnd = textarea.selectionEnd;

    const textBeforeCursor = value.substring(0, selectionStart);
    const textAfterCursor = value.substring(selectionEnd);

    // Find the word being typed to replace it with the suggestion
    const words = textBeforeCursor.split(/(\s+)/);
    
    // Replace the last word fragment with the suggestion
    // Go backwards to find the last non-space chunk
    let replaced = false;
    for (let i = words.length - 1; i >= 0; i--) {
      if (words[i].trim().length > 0 && !replaced) {
        words[i] = suggestion;
        replaced = true;
        break;
      }
    }

    const newTextBeforeCursor = words.join("");
    const newValue = newTextBeforeCursor + " " + textAfterCursor;

    onChange(newValue);

    // Refocus and place cursor after the inserted word
    setTimeout(() => {
      textarea.focus();
      const newCursorPos = newTextBeforeCursor.length + 1;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };


  const handleInjectCie11 = (diag: CIE11Diagnosis) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    const before = value.substring(0, start);
    const after = value.substring(end);

    const insertion = `[CIE-11: ${diag.code} - ${diag.name}]`;
    const separator = before.length > 0 && !before.endsWith(" ") && !before.endsWith("\n") ? " " : "";
    const newValue = before + separator + insertion + " " + after;

    onChange(newValue);

    const newCursorPos = start + separator.length + insertion.length + 1;
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  // Estructurar texto en formato SOAP (PSI-30): llama a Gemini si hay consentimiento,
  // si no ofrece la plantilla SOAP local. El resultado siempre es borrador editable.
  const handleStructureSoap = async () => {
    if (!value.trim()) {
      setStructureError("Escribe o dicta algo antes de estructurar.");
      return;
    }
    setStructureError("");

    if (aiConsent && patientId) {
      setIsStructuring(true);
      try {
        const structured = await structureNote(patientId, value);
        if (structured) {
          onChange(structured);
        } else {
          // Sin consentimiento o error → fallback local
          onChange(getSoapTemplate());
          setStructureError("Sin consentimiento de IA — plantilla SOAP local aplicada.");
        }
      } catch {
        setStructureError("Error al estructurar con IA. Usa la plantilla SOAP local.");
        onChange(getSoapTemplate());
      } finally {
        setIsStructuring(false);
      }
    } else {
      // Sin consentimiento: ofrecer plantilla local
      onChange(getSoapTemplate());
      setStructureError("Sin consentimiento de IA — plantilla SOAP local aplicada.");
    }
  };

  return (
    <div className={`flex flex-col space-y-2.5 w-full font-sans ${className}`}>
      
      {/* Action and Control Row */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-50 dark:bg-slate-950 rounded-md border border-slate-200 dark:border-slate-800 text-[11px]">
        {/* Indicators */}
        <span className="flex items-center gap-1 text-slate-400 font-medium mr-1 select-none shrink-0">
          <Cpu className="h-3 w-3 text-teal-500" />
          <span>Sugerencias:</span>
        </span>

        {/* Suggestion Pills */}
        {suggestions.length === 0 && aiSuggestions.length === 0 && snippetSuggestions.length === 0 && !aiLoading && (
          <span className="text-slate-400 italic mr-2">Escribe términos clínicos o "/" para atajos...</span>
        )}

        {/* Snippet Suggestions (PSI-31): shown when last word starts with "/" */}
        {snippetSuggestions.map((snippet) => (
          <button
            key={`snippet-${snippet.trigger}`}
            type="button"
            onClick={() => handleSnippetClick(snippet)}
            className="px-2 py-0.5 bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/30 dark:hover:bg-violet-900/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/60 rounded text-[11px] cursor-pointer transition-colors flex items-center gap-1 font-sans max-w-[200px]"
            title={snippet.expanded.replace(/\n/g, ' ').slice(0, 80)}
          >
            <Hash className="h-3 w-3 text-violet-400 shrink-0" />
            <span className="font-semibold">{snippet.trigger}</span>
            <span className="text-violet-400 truncate italic text-[10px]"> {snippet.expanded.replace(/\n/g, ' ').slice(0, 30)}</span>
          </button>
        ))}

        {/* Local Adaptive ML Suggestions */}
        {suggestions.map((sug) => (
          <button
            key={`local-${sug}`}
            type="button"
            onClick={() => handleSuggestionClick(sug)}
            className="px-2 py-0.5 bg-white dark:bg-slate-850 hover:bg-teal-50 dark:hover:bg-teal-900/40 text-slate-800 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-850 rounded text-[11px] cursor-pointer transition-colors flex items-center gap-1 font-sans"
          >
            <Clock className="h-3 w-3 text-slate-400 shrink-0" />
            <span className="font-medium">{sug}</span>
          </button>
        ))}

        {/* Gemini AI Contextual Suggestions */}
        {aiSuggestions.map((sug) => (
          <button
            key={`ai-${sug}`}
            type="button"
            onClick={() => handleSuggestionClick(sug)}
            className="px-2 py-0.5 bg-teal-500 hover:bg-teal-600 text-white border border-teal-600 rounded text-[11px] cursor-pointer transition-colors flex items-center gap-1 font-sans"
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="font-semibold">{sug}</span>
          </button>
        ))}

        {aiLoading && (
          <span className="flex items-center gap-1 text-teal-600 dark:text-teal-400 animate-pulse font-medium ml-1 text-[11px] shrink-0">
            <span className="h-2 w-2 rounded-full bg-teal-500 animate-ping" />
            <span>Analizando...</span>
          </span>
        )}

        {/* Interactive Feature Group (Voice & CIE-11) */}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          {/* CIE-11 Connector Button */}
          <button
            type="button"
            onClick={() => setShowCiePanel(!showCiePanel)}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold uppercase border cursor-pointer transition-all ${
              showCiePanel
                ? "bg-blue-500 text-white border-blue-600"
                : "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800/80 hover:bg-blue-100"
            }`}
            title="Abrir buscador de códigos clínicos CIE-11"
          >
            <Book className="h-3 w-3" />
            <span>CIE-11</span>
          </button>

          {/* Voice Dictation Button */}
          <button
            type="button"
            onClick={toggleDictation}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold uppercase border cursor-pointer transition-all ${
              isDictating
                ? "bg-red-650 text-white border-red-700 animate-pulse"
                : "bg-teal-550 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border-teal-200 dark:border-teal-800 hover:bg-teal-100"
            }`}
            title="Activar/desactivar dictado clínico por voz en tiempo real"
          >
            {isDictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
            <span>{isDictating ? "Parar Voz" : "Dictar Nota"}</span>
          </button>

          {/* Copiloto Gemini Toggle */}
          <button
            type="button"
            onClick={() => setIsAiMode(!isAiMode)}
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase border cursor-pointer transition-all ${
              isAiMode
                ? "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                : "bg-slate-50 dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
            }`}
          >
            <Brain className="h-3 w-3" />
            <span>IA</span>
          </button>

          {/* SOAP Structure Button (PSI-30) */}
          {value.trim().length > 0 && (
            <button
              type="button"
              onClick={handleStructureSoap}
              disabled={isStructuring}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold uppercase border cursor-pointer transition-all ${
                isStructuring
                  ? "bg-violet-200 dark:bg-violet-900/40 text-violet-400 border-violet-300 dark:border-violet-700 cursor-wait"
                  : "bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800/80 hover:bg-violet-100 dark:hover:bg-violet-900/40"
              }`}
              title={
                aiConsent && patientId
                  ? "Estructurar el texto en formato SOAP con IA (borrador editable)"
                  : "Sin consentimiento IA — aplicar plantilla SOAP local"
              }
            >
              {isStructuring ? (
                <Loader className="h-3 w-3 animate-spin" />
              ) : (
                <FileText className="h-3 w-3" />
              )}
              <span>{isStructuring ? "Estructurando..." : "SOAP"}</span>
            </button>
          )}
        </div>
      </div>

      {/* CIE-11 Search & Connector Panel */}
      {showCiePanel && (
        <div className="p-3 bg-blue-50/40 dark:bg-slate-900 rounded-lg border border-blue-200 dark:border-blue-900/40 space-y-2 pointer-events-auto">
          <div className="flex justify-between items-center">
            <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 tracking-wider flex items-center gap-1">
              <Tag className="h-3.5 w-3.5" />
              Conector y Buscador Oficial Diagnósticos CIE-11
            </span>
            <button
              onClick={() => setShowCiePanel(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-2 pointer-events-none">
              <Search className="h-3.5 w-3.5 text-slate-400" />
            </span>
            <input
              type="text"
              value={cieSearchQuery}
              onChange={(e) => setCieSearchQuery(e.target.value)}
              placeholder="Busca trastorno o código (ej: ansiedad, 6A02, autismo, depresión, burnout...)"
              className="w-full pl-7.5 pr-3 py-1 text-xs rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900 dark:text-white"
            />
          </div>

          {/* Results List */}
          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
            {cieResults.length === 0 ? (
              <span className="block text-[10px] text-slate-400 italic text-center py-2">
                No se encontraron diagnósticos CIE-11 para tu búsqueda.
              </span>
            ) : (
              cieResults.map((diag) => (
                <div
                  key={diag.code}
                  className="p-2 bg-white dark:bg-slate-950 rounded border border-slate-100 dark:border-slate-850 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-all flex justify-between items-start gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.2 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold font-mono text-[9px] rounded">
                        {diag.code}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-white text-[11px] leading-tight">
                        {diag.name}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      {diag.description}
                    </p>
                    <span className="block text-[8px] text-slate-400 font-medium">
                      Capítulo: {diag.chapter}
                    </span>
                  </div>
                  
                  <button
                    type="button"
                    onClick={() => handleInjectCie11(diag)}
                    className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded text-[9px] shrink-0 flex items-center gap-0.5 cursor-pointer shadow-xs"
                    title="Inyectar en la nota clínica"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Inyectar</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Voice Dictation Status Bar */}
      {isDictating && (
        <div className="p-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 rounded text-[11px] text-red-600 dark:text-red-400 flex justify-between items-center animate-pulse">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping shrink-0" />
            <span className="font-bold">Dictado por voz activo...</span>
            <span className="italic text-[10px] text-slate-500 dark:text-slate-400">
              Usa comandos verbales de puntuación como "punto", "coma", o "punto y aparte"
            </span>
          </div>
          <button
            onClick={() => recognition?.stop()}
            className="text-[10px] underline font-bold hover:text-red-800 cursor-pointer"
          >
            Parar dictado
          </button>
        </div>
      )}

      {dictationError && (
        <div className="p-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-250 dark:border-amber-900/30 rounded text-[11px] text-amber-600 dark:text-amber-400 flex items-start gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{dictationError}</span>
        </div>
      )}

      {structureError && (
        <div className="p-2 bg-violet-50 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-900/30 rounded text-[11px] text-violet-600 dark:text-violet-400 flex items-start gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{structureError}</span>
        </div>
      )}

      {/* Editor Textarea */}
      <div className="relative">
        <textarea
          id={id}
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full min-h-[160px] p-3 text-xs border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 focus:border-teal-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-md leading-relaxed transition-all resize-y font-sans"
        />
        
        {/* Micro E2EE indicator */}
        <div className="absolute bottom-2 right-2 flex items-center gap-1 text-[9px] bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded border border-slate-250 dark:border-slate-800 select-none">
          <CheckCircle className="h-3 w-3 text-teal-500" />
          <span>Localmente Cifrado (E2EE)</span>
        </div>
      </div>
    </div>
  );
}

function LoaderIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
