import React, { useState, useRef, useEffect } from "react";
import { 
  Plus, 
  Trash2, 
  ArrowLeft, 
  Save, 
  HelpCircle, 
  RefreshCw, 
  UserPlus, 
  Share2, 
  Activity, 
  Check, 
  Link as LinkIcon, 
  Printer 
} from "lucide-react";
import { Genogram, GenogramNode, GenogramLink } from "../types";

interface GenogramWorkspaceProps {
  patientId: string;
  patientName: string;
  onSave: (genogram: Genogram) => void;
  initialGenogram: Genogram;
  onBack: () => void;
}

export default function GenogramWorkspace({
  patientId,
  patientName,
  onSave,
  initialGenogram,
  onBack
}: GenogramWorkspaceProps) {
  const [nodes, setNodes] = useState<GenogramNode[]>(initialGenogram.nodes);
  const [links, setLinks] = useState<GenogramLink[]>(initialGenogram.links);
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [showLegend, setShowLegend] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Form states for adding a node
  const [newName, setNewName] = useState("");
  const [newGender, setNewGender] = useState<"masculino" | "femenino" | "otro">("masculino");
  const [newBirthYear, setNewBirthYear] = useState("");
  const [newDeathYear, setNewDeathYear] = useState("");
  const [newIsDeceased, setNewIsDeceased] = useState(false);
  const [newRole, setNewRole] = useState<GenogramNode["role"]>("otro");

  // Form states for adding a link
  const [linkFrom, setLinkFrom] = useState("");
  const [linkTo, setLinkTo] = useState("");
  const [linkType, setLinkType] = useState<GenogramLink["type"]>("matrimonio");
  const [linkDateLabel, setLinkDateLabel] = useState("");

  const canvasRef = useRef<SVGSVGElement | null>(null);

  // Sync state if initial changes
  useEffect(() => {
    setNodes(initialGenogram.nodes);
    setLinks(initialGenogram.links);
  }, [initialGenogram]);

  // Node Drag and Drop with PointerEvents
  const handlePointerDown = (e: React.PointerEvent<SVGElement>, nodeId: string) => {
    e.preventDefault();
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;

    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      // Calculate local coordinates within SVG
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      setDraggedNodeId(nodeId);
      setDragOffset({
        x: mouseX - (node.x || 0),
        y: mouseY - (node.y || 0)
      });
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggedNodeId) return;

    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Keep nodes within reasonable SVG boundaries
      const newX = Math.max(20, Math.min(800, mouseX - dragOffset.x));
      const newY = Math.max(20, Math.min(480, mouseY - dragOffset.y));

      setNodes(prev =>
        prev.map(n => (n.id === draggedNodeId ? { ...n, x: Math.round(newX), y: Math.round(newY) } : n))
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggedNodeId) {
      setDraggedNodeId(null);
    }
  };

  // Add a new node (family member)
  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    // Place new node slightly offset from patient node or centered
    const patientNode = nodes.find(n => n.isIndex);
    const baseX = patientNode?.x ? patientNode.x + 120 : 300;
    const baseY = patientNode?.y ? patientNode.y - 60 : 200;

    const newNode: GenogramNode = {
      id: `node-${Date.now()}`,
      name: newName.trim(),
      gender: newGender,
      isIndex: false,
      isDeceased: newIsDeceased,
      birthYear: newBirthYear.trim() || undefined,
      deathYear: newIsDeceased ? (newDeathYear.trim() || "N/A") : undefined,
      role: newRole,
      x: baseX + (Math.random() * 40 - 20),
      y: baseY + (Math.random() * 40 - 20)
    };

    setNodes(prev => [...prev, newNode]);
    
    // Reset fields
    setNewName("");
    setNewBirthYear("");
    setNewDeathYear("");
    setNewIsDeceased(false);
    setNewRole("otro");
  };

  // Delete a node
  const handleDeleteNode = (id: string) => {
    // Delete links involving this node too
    setNodes(prev => prev.filter(n => n.id !== id));
    setLinks(prev => prev.filter(l => l.from !== id && l.to !== id));
  };

  // Add a connection (link)
  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkFrom || !linkTo || linkFrom === linkTo) return;

    // Check if link already exists
    const exists = links.some(
      l => (l.from === linkFrom && l.to === linkTo) || (l.from === linkTo && l.to === linkFrom)
    );
    if (exists) {
      alert("Ya existe una relación o enlace entre estas dos personas.");
      return;
    }

    const newLink: GenogramLink = {
      id: `link-${Date.now()}`,
      from: linkFrom,
      to: linkTo,
      type: linkType,
      dateLabel: linkDateLabel.trim() || undefined
    };

    setLinks(prev => [...prev, newLink]);
    setLinkDateLabel("");
  };

  // Delete a link
  const handleDeleteLink = (id: string) => {
    setLinks(prev => prev.filter(l => l.id !== id));
  };

  // Save genogram
  const handleSave = () => {
    const gen: Genogram = {
      patientId,
      nodes,
      links
    };
    onSave(gen);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  // Auto-layout / Reset Layout
  const handleResetLayout = () => {
    if (window.confirm("¿Seguro que deseas reiniciar el diseño del genograma? Se reubicarán los elementos.")) {
      // Re-initialize with standard preset or simple layout
      const patientNode = nodes.find(n => n.isIndex);
      if (!patientNode) return;

      const pX = 400;
      const pY = 320;

      const updatedNodes = nodes.map(n => {
        if (n.isIndex) return { ...n, x: pX, y: pY };
        if (n.role === "madre") return { ...n, x: pX + 80, y: pY - 140 };
        if (n.role === "padre") return { ...n, x: pX - 80, y: pY - 140 };
        if (n.role === "pareja") return { ...n, x: pX + 160, y: pY };
        if (n.role === "hermano" || n.role === "hermana") return { ...n, x: pX - 160, y: pY };
        if (n.role === "hijo" || n.role === "hija") return { ...n, x: pX + 80, y: pY + 130 };
        return { ...n, x: pX + (Math.random() * 200 - 100), y: pY - 80 };
      });

      setNodes(updatedNodes);
    }
  };

  // Vector calculation helper for custom stroke / links
  const renderLinkElement = (link: GenogramLink) => {
    const fromNode = nodes.find(n => n.id === link.from);
    const toNode = nodes.find(n => n.id === link.to);
    if (!fromNode || !toNode) return null;

    // Node bounds offset (assuming node is 34x34)
    const x1 = (fromNode.x || 0) + 17;
    const y1 = (fromNode.y || 0) + 17;
    const x2 = (toNode.x || 0) + 17;
    const y2 = (toNode.y || 0) + 17;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return null;

    const ux = dx / len;
    const uy = dy / len;
    const px = -uy; // Perpendicular vector
    const py = ux;

    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;

    // Stroke styles based on clinical genogram rules (McGoldrick standards)
    let strokeColor = "#475569"; // Slate 600
    let strokeWidth = "2";
    let dashArray = "";
    let customPathD = "";

    if (link.type === "pareja_no_casada") {
      dashArray = "5 4";
    } else if (link.type === "distante") {
      dashArray = "2 3";
      strokeColor = "#94a3b8";
    } else if (link.type === "muy_unidos") {
      // Render as triple line
      return (
        <g key={link.id}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0d9488" strokeWidth="1.5" />
          <line x1={x1 + px * 4} y1={y1 + py * 4} x2={x2 + px * 4} y2={y2 + py * 4} stroke="#0d9488" strokeWidth="1.5" />
          <line x1={x1 - px * 4} y1={y1 - py * 4} x2={x2 - px * 4} y2={y2 - py * 4} stroke="#0d9488" strokeWidth="1.5" />
          {link.dateLabel && (
            <text x={mx} y={my - 8} textAnchor="middle" fontSize="9" fontWeight="bold" className="fill-teal-700 bg-white font-mono">
              {link.dateLabel}
            </text>
          )}
        </g>
      );
    } else if (link.type === "conflictivo" || link.type === "pobre_conflictivo") {
      // Calculate zig-zag path
      const steps = Math.max(4, Math.floor(len / 8));
      let pathD = `M ${x1} ${y1}`;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const cx = x1 + dx * t;
        const cy = y1 + dy * t;
        const amp = i % 2 === 0 ? 5 : -5;
        pathD += ` L ${cx + px * amp} ${cy + py * amp}`;
      }
      pathD += ` L ${x2} ${y2}`;

      return (
        <g key={link.id}>
          <path d={pathD} fill="none" stroke="#ef4444" strokeWidth="2" strokeLinejoin="round" />
          {link.dateLabel && (
            <text x={mx} y={my - 8} textAnchor="middle" fontSize="9" fontWeight="bold" className="fill-red-600 font-mono">
              {link.dateLabel}
            </text>
          )}
        </g>
      );
    } else if (link.type === "fusionados_conflictivos") {
      // Double solid line + zig-zag red line
      const steps = Math.max(4, Math.floor(len / 8));
      let zigPath = `M ${x1} ${y1}`;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const cx = x1 + dx * t;
        const cy = y1 + dy * t;
        const amp = i % 2 === 0 ? 4 : -4;
        zigPath += ` L ${cx + px * amp} ${cy + py * amp}`;
      }
      zigPath += ` L ${x2} ${y2}`;

      return (
        <g key={link.id}>
          <line x1={x1 + px * 3} y1={y1 + py * 3} x2={x2 + px * 3} y2={y2 + py * 3} stroke="#0d9488" strokeWidth="1.5" />
          <line x1={x1 - px * 3} y1={y1 - py * 3} x2={x2 - px * 3} y2={y2 - py * 3} stroke="#0d9488" strokeWidth="1.5" />
          <path d={zigPath} fill="none" stroke="#ef4444" strokeWidth="1.5" strokeLinejoin="round" />
          {link.dateLabel && (
            <text x={mx} y={my - 8} textAnchor="middle" fontSize="9" fontWeight="bold" className="fill-amber-600 font-mono">
              {link.dateLabel}
            </text>
          )}
        </g>
      );
    }

    // Standard rendering with potential slashes for divorces / separations
    const isSeparation = link.type === "separacion";
    const isDivorce = link.type === "divorcio";

    return (
      <g key={link.id}>
        <line 
          x1={x1} 
          y1={y1} 
          x2={x2} 
          y2={y2} 
          stroke={strokeColor} 
          strokeWidth={strokeWidth} 
          strokeDasharray={dashArray} 
        />
        
        {/* Draw diagonal slashes for divorce (2 lines) or separation (1 line) */}
        {isSeparation && (
          <line 
            x1={mx - px * 6 - ux * 4} 
            y1={my - py * 6 - uy * 4} 
            x2={mx + px * 6 + ux * 4} 
            y2={my + py * 6 + uy * 4} 
            stroke="#ef4444" 
            strokeWidth="2" 
          />
        )}
        {isDivorce && (
          <g>
            <line 
              x1={mx - px * 6 - ux * 6} 
              y1={my - py * 6 - uy * 6} 
              x2={mx + px * 6 - ux * 2} 
              y2={my + py * 6 - uy * 2} 
              stroke="#ef4444" 
              strokeWidth="2" 
            />
            <line 
              x1={mx - px * 6 + ux * 2} 
              y1={my - py * 6 + uy * 2} 
              x2={mx + px * 6 + ux * 6} 
              y2={my + py * 6 + uy * 6} 
              stroke="#ef4444" 
              strokeWidth="2" 
            />
          </g>
        )}

        {link.dateLabel && (
          <text 
            x={mx} 
            y={my - 6} 
            textAnchor="middle" 
            fontSize="9" 
            className="fill-slate-600 dark:fill-slate-300 font-bold font-mono bg-white dark:bg-slate-900"
          >
            {link.dateLabel}
          </text>
        )}
      </g>
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4 font-sans print:bg-white">
      
      {/* Header and top commands */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-2 border-b border-slate-200 dark:border-slate-800 print:hidden">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5 font-display">
            <Activity className="h-4.5 w-4.5 text-teal-600" />
            Creador de Genogramas Clínicos: {patientName}
          </h1>
          <p className="text-[11px] text-slate-500">
            Diseña el mapa relacional familiar y sistémico de tu paciente. Arrastra las figuras para reordenar.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
          <button
            onClick={onBack}
            className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver a Ficha</span>
          </button>
          
          <button
            onClick={handleResetLayout}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md text-xs cursor-pointer flex items-center gap-1"
            title="Restablecer diseño predeterminado"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reubicar</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-md text-xs cursor-pointer flex items-center gap-1"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir Genograma</span>
          </button>

          <button
            onClick={handleSave}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-all shadow-xs"
          >
            {saveSuccess ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>¡Guardado!</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>Guardar Cambios</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        
        {/* Controls Sidebar - Left Column */}
        <div className="lg:col-span-1 space-y-3 print:hidden">
          
          {/* Add Family Member form */}
          <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs">
            <h3 className="font-bold text-slate-800 dark:text-white text-[11px] uppercase tracking-wider pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1 font-display">
              <UserPlus className="h-3.5 w-3.5 text-teal-600" />
              1. Añadir Familiar
            </h3>

            <form onSubmit={handleAddNode} className="space-y-2 mt-2">
              <div>
                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Nombre / Etiqueta</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Elena (Madre)"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Género</label>
                  <select
                    value={newGender}
                    onChange={(e) => setNewGender(e.target.value as any)}
                    className="w-full px-1.5 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="masculino">Hombre (◻)</option>
                    <option value="femenino">Mujer (◯)</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Rol Familiar</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as any)}
                    className="w-full px-1.5 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="padre">Padre</option>
                    <option value="madre">Madre</option>
                    <option value="pareja">Pareja/Cónyuge</option>
                    <option value="hijo">Hijo</option>
                    <option value="hija">Hija</option>
                    <option value="hermano">Hermano</option>
                    <option value="hermana">Hermana</option>
                    <option value="abuelo_paterno">Abuelo P.</option>
                    <option value="abuela_paterna">Abuela P.</option>
                    <option value="abuelo_materno">Abuelo M.</option>
                    <option value="abuela_materna">Abuela M.</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Año Nacimiento</label>
                  <input
                    type="text"
                    placeholder="1965"
                    value={newBirthYear}
                    onChange={(e) => setNewBirthYear(e.target.value)}
                    className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-400 font-semibold py-1">
                    <input
                      type="checkbox"
                      checked={newIsDeceased}
                      onChange={(e) => setNewIsDeceased(e.target.checked)}
                      className="rounded accent-teal-600"
                    />
                    <span>¿Fallecido?</span>
                  </label>
                </div>
              </div>

              {newIsDeceased && (
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Año Fallecimiento</label>
                  <input
                    type="text"
                    placeholder="2021"
                    value={newDeathYear}
                    onChange={(e) => setNewDeathYear(e.target.value)}
                    className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar Miembro</span>
              </button>
            </form>
          </div>

          {/* Connect relationships form */}
          <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs">
            <h3 className="font-bold text-slate-800 dark:text-white text-[11px] uppercase tracking-wider pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1 font-display">
              <LinkIcon className="h-3.5 w-3.5 text-teal-600" />
              2. Conectar Relación
            </h3>

            <form onSubmit={handleAddLink} className="space-y-2 mt-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Familiar 1</label>
                  <select
                    value={linkFrom}
                    required
                    onChange={(e) => setLinkFrom(e.target.value)}
                    className="w-full px-1 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">-- Elige --</option>
                    {nodes.map(n => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Familiar 2</label>
                  <select
                    value={linkTo}
                    required
                    onChange={(e) => setLinkTo(e.target.value)}
                    className="w-full px-1 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">-- Elige --</option>
                    {nodes.map(n => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Línea o Tipo de Vínculo</label>
                <select
                  value={linkType}
                  onChange={(e) => setLinkType(e.target.value as any)}
                  className="w-full px-1.5 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="matrimonio">Matrimonio (Línea sólida)</option>
                  <option value="pareja_no_casada">Pareja de hecho (Doble línea discontinua)</option>
                  <option value="separacion">Separación (1 raya roja /)</option>
                  <option value="divorcio">Divorcio (Doble raya roja //)</option>
                  <option value="muy_unidos">Muy Unidos (Triple línea verde)</option>
                  <option value="conflictivo">Conflictivo (Zigzag rojo ⚡)</option>
                  <option value="fusionados_conflictivos">Fusión Conflictiva (Verde triple + zigzag)</option>
                  <option value="distante">Distante (Punteado suave)</option>
                </select>
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Etiqueta de Fecha / Texto</label>
                <input
                  type="text"
                  placeholder="Ej: m.86, s.94, se conocieron 1989"
                  value={linkDateLabel}
                  onChange={(e) => setLinkDateLabel(e.target.value)}
                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans"
                />
              </div>

              <button
                type="submit"
                disabled={!linkFrom || !linkTo}
                className="w-full py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1"
              >
                <LinkIcon className="h-3.5 w-3.5" />
                <span>Crear Vínculo</span>
              </button>
            </form>
          </div>

        </div>

        {/* Dynamic Vector Genogram Board - 3 Columns */}
        <div className="lg:col-span-3 space-y-3 print:col-span-4">
          
          {/* Main Visualizer SVG Canvas */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden select-none">
            
            <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-850 text-[10px] text-slate-500 select-none pointer-events-none">
              <HelpCircle className="h-3.5 w-3.5 text-teal-600" />
              <span>Arrastra cualquier figura para reubicar libremente el genograma.</span>
            </div>

            <svg 
              ref={canvasRef}
              viewBox="0 0 820 500" 
              className="w-full h-[500px] bg-slate-50/50 dark:bg-slate-950/30 cursor-crosshair"
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              <defs>
                {/* Patterns or icons if necessary */}
              </defs>

              {/* Grid Background */}
              <g className="opacity-10 dark:opacity-5 pointer-events-none print:hidden">
                <path d="M 40 0 L 40 500 M 80 0 L 80 500 M 120 0 L 120 500 M 160 0 L 160 500 M 200 0 L 200 500 M 240 0 L 240 500 M 280 0 L 280 500 M 320 0 L 320 500 M 360 0 L 360 500 M 400 0 L 400 500 M 440 0 L 440 500 M 480 0 L 480 500 M 520 0 L 520 500 M 560 0 L 560 500 M 600 0 L 600 500 M 640 0 L 640 500 M 680 0 L 680 500 M 720 0 L 720 500 M 760 0 L 760 500" fill="none" stroke="#94a3b8" strokeWidth="0.5" />
                <path d="M 0 40 L 820 40 M 0 80 L 820 80 M 0 120 L 820 120 M 0 160 L 820 160 M 0 200 L 820 200 M 0 240 L 820 240 M 0 280 L 820 280 M 0 320 L 820 320 M 0 360 L 820 360 M 0 400 L 820 400 M 0 440 L 820 440 M 0 480 L 820 480" fill="none" stroke="#94a3b8" strokeWidth="0.5" />
              </g>

              {/* Render Links (Lines first, so they are behind nodes!) */}
              {links.map(renderLinkElement)}

              {/* Render Nodes */}
              {nodes.map((node) => {
                const x = node.x || 300;
                const y = node.y || 200;
                const isMale = node.gender === "masculino";
                const isFemale = node.gender === "femenino";

                return (
                  <g 
                    key={node.id} 
                    className="cursor-pointer group"
                    onPointerDown={(e) => handlePointerDown(e, node.id)}
                  >
                    {/* Shadow highlight under dragged node */}
                    {draggedNodeId === node.id && (
                      <circle cx={x + 17} cy={y + 17} r="25" fill="#0d9488" opacity="0.15" className="animate-pulse" />
                    )}

                    {/* MALE Symbol: SQUARE */}
                    {isMale && (
                      <g>
                        {/* Outer Square */}
                        <rect 
                          x={x} 
                          y={y} 
                          width="34" 
                          height="34" 
                          className={`fill-white dark:fill-slate-900 stroke-2 ${
                            node.isIndex 
                              ? "stroke-teal-600" 
                              : "stroke-slate-700 dark:stroke-slate-300"
                          }`}
                          rx="2"
                        />
                        {/* Double Line for Person Index (identified patient) */}
                        {node.isIndex && (
                          <rect 
                            x={x + 4} 
                            y={y + 4} 
                            width="26" 
                            height="26" 
                            fill="none" 
                            className="stroke-teal-600 stroke-1"
                            rx="1.5"
                          />
                        )}
                        {/* Deceased symbol: X inside */}
                        {node.isDeceased && (
                          <g>
                            <line x1={x + 1} y1={y + 1} x2={x + 33} y2={y + 33} stroke="#475569" strokeWidth="1.5" />
                            <line x1={x + 33} y1={y + 1} x2={x + 1} y2={y + 33} stroke="#475569" strokeWidth="1.5" />
                          </g>
                        )}
                      </g>
                    )}

                    {/* FEMALE Symbol: CIRCLE */}
                    {isFemale && (
                      <g>
                        {/* Outer Circle */}
                        <circle 
                          cx={x + 17} 
                          cy={y + 17} 
                          r="17" 
                          className={`fill-white dark:fill-slate-900 stroke-2 ${
                            node.isIndex 
                              ? "stroke-teal-600" 
                              : "stroke-slate-700 dark:stroke-slate-300"
                          }`}
                        />
                        {/* Double Line for Person Index */}
                        {node.isIndex && (
                          <circle 
                            cx={x + 17} 
                            cy={y + 17} 
                            r="13" 
                            fill="none" 
                            className="stroke-teal-600 stroke-1"
                          />
                        )}
                        {/* Deceased symbol: X inside */}
                        {node.isDeceased && (
                          <g>
                            <line x1={x + 5} y1={y + 5} x2={x + 29} y2={y + 29} stroke="#475569" strokeWidth="1.5" />
                            <line x1={x + 29} y1={y + 5} x2={x + 5} y2={y + 29} stroke="#475569" strokeWidth="1.5" />
                          </g>
                        )}
                      </g>
                    )}

                    {/* OTHER Symbol: Diamond / Octagon for No Binary */}
                    {!isMale && !isFemale && (
                      <g>
                        <polygon 
                          points={`${x+17},${y} ${x+34},${y+17} ${x+17},${y+34} ${x},${y+17}`}
                          className={`fill-white dark:fill-slate-900 stroke-2 ${
                            node.isIndex 
                              ? "stroke-teal-600" 
                              : "stroke-slate-700 dark:stroke-slate-300"
                          }`}
                        />
                        {node.isIndex && (
                          <polygon 
                            points={`${x+17},${y+4} ${x+30},${y+17} ${x+17},${y+30} ${x+4},${y+17}`}
                            fill="none" 
                            className="stroke-teal-600 stroke-1"
                          />
                        )}
                        {node.isDeceased && (
                          <g>
                            <line x1={x + 5} y1={y + 17} x2={x + 29} y2={y + 17} stroke="#475569" strokeWidth="1.5" />
                            <line x1={x + 17} y1={y + 5} x2={x + 17} y2={y + 29} stroke="#475569" strokeWidth="1.5" />
                          </g>
                        )}
                      </g>
                    )}

                    {/* Birth / Death Year Above Node */}
                    <text 
                      x={x + 17} 
                      y={y - 6} 
                      textAnchor="middle" 
                      fontSize="9" 
                      className="fill-slate-400 dark:fill-slate-500 font-bold font-mono"
                    >
                      {node.birthYear ? node.birthYear : ""}
                      {node.isDeceased && node.deathYear ? ` - ${node.deathYear}` : ""}
                    </text>

                    {/* Family Name & Role Label Below Node */}
                    <text 
                      x={x + 17} 
                      y={y + 46} 
                      textAnchor="middle" 
                      fontSize="10" 
                      className="fill-slate-900 dark:fill-white font-bold leading-none font-sans"
                    >
                      {node.name}
                    </text>
                    <text 
                      x={x + 17} 
                      y={y + 56} 
                      textAnchor="middle" 
                      fontSize="8" 
                      className="fill-slate-400 dark:fill-slate-500 uppercase font-bold tracking-wider"
                    >
                      {node.role}
                    </text>

                    {/* Delete node option only on hover (SVG delete triggers) */}
                    {!node.isIndex && (
                      <g 
                        className="opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer print:hidden"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node.id);
                        }}
                      >
                        <circle cx={x + 36} cy={y - 4} r="7" fill="#ef4444" />
                        <text x={x + 36} y={y - 1} textAnchor="middle" fontSize="9" fontWeight="bold" fill="white">×</text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Interactive Legend and Lists of entities */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            
            {/* Símbolos Legend */}
            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs md:col-span-1">
              <h4 className="text-[10px] font-bold text-slate-800 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1">Simbología del Genograma</h4>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 mt-2 text-[10px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <div className="w-3.5 h-3.5 border-2 border-slate-600 rounded-sm" />
                  <span>Hombre</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3.5 h-3.5 border-2 border-slate-600 rounded-full" />
                  <span>Mujer</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3.5 h-3.5 border-4 border-teal-600 rounded-full" />
                  <span>Persona Índice</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-3.5 h-3.5 border-2 border-slate-600 flex items-center justify-center text-[8px] font-bold">X</div>
                  <span>Fallecido</span>
                </div>
                <div className="flex items-center gap-1.5 col-span-2 border-t border-slate-100 dark:border-slate-850 pt-1.5">
                  <div className="h-0.5 w-6 bg-slate-600" />
                  <span>Matrimonio</span>
                </div>
                <div className="flex items-center gap-1.5 col-span-2">
                  <div className="h-0.5 w-6 bg-slate-600 border-t border-dashed" />
                  <span>Pareja de Hecho</span>
                </div>
                <div className="flex items-center gap-1.5 col-span-2">
                  <div className="h-0.5 w-6 bg-teal-600 border-b-2 border-teal-600" />
                  <span>Muy Unidos</span>
                </div>
                <div className="flex items-center gap-1.5 col-span-2">
                  <div className="h-1 w-6 bg-red-400 rounded-xs" style={{ backgroundImage: "linear-gradient(45deg, #ef4444 25%, transparent 25%, transparent 50%, #ef4444 50%, #ef4444 75%, transparent 75%, transparent)" }} />
                  <span>Conflictivo</span>
                </div>
              </div>
            </div>

            {/* List of nodes */}
            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs md:col-span-1">
              <h4 className="text-[10px] font-bold text-slate-800 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1">Miembros de la Familia ({nodes.length})</h4>
              <div className="mt-2 max-h-[100px] overflow-y-auto space-y-1 text-[10px] scrollbar-thin">
                {nodes.map(n => (
                  <div key={n.id} className="flex justify-between items-center bg-slate-50 dark:bg-slate-950 p-1 rounded">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {n.name} <span className="text-[8px] text-slate-400">({n.role})</span>
                    </span>
                    {!n.isIndex && (
                      <button 
                        onClick={() => handleDeleteNode(n.id)}
                        className="text-red-500 hover:text-red-700 p-0.5"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* List of relationships */}
            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs md:col-span-1">
              <h4 className="text-[10px] font-bold text-slate-800 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1">Vínculos & Relaciones ({links.length})</h4>
              <div className="mt-2 max-h-[100px] overflow-y-auto space-y-1 text-[10px] scrollbar-thin">
                {links.length === 0 ? (
                  <p className="text-[9px] text-slate-400 italic text-center py-2">Sin conexiones.</p>
                ) : (
                  links.map(l => {
                    const fromN = nodes.find(n => n.id === l.from);
                    const toN = nodes.find(n => n.id === l.to);
                    return (
                      <div key={l.id} className="flex justify-between items-center bg-slate-50 dark:bg-slate-950 p-1 rounded">
                        <span className="text-slate-700 dark:text-slate-300 font-medium truncate max-w-[140px]">
                          {fromN?.name.split(" ")[0]} ↔ {toN?.name.split(" ")[0]}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-[8px] px-1 py-0.2 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded uppercase font-bold">
                            {l.type.substring(0, 8)}
                          </span>
                          <button 
                            onClick={() => handleDeleteLink(l.id)}
                            className="text-red-500 hover:text-red-700 p-0.5"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
