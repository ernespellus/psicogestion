/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Banner de banderas rojas deterministas (PSI-21c, ADR-10). Puramente presentacional:
// recibe las `RedFlag[]` ya evaluadas por `evaluateRedFlags()` (100% local, sin IA ni
// conexión) y solo las muestra con su fuente y acción recomendada.

import React from "react";
import { AlertOctagon } from "lucide-react";
import type { RedFlag } from "../../utils/redFlags";

interface RedFlagBannerProps {
  flags: RedFlag[];
}

export default function RedFlagBanner({ flags }: RedFlagBannerProps) {
  if (flags.length === 0) return null;

  return (
    <div className="p-3.5 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-lg space-y-2.5">
      {flags.map(flag => (
        <div key={flag.id} className="flex gap-2.5 text-xs text-red-800 dark:text-red-300">
          <AlertOctagon className="h-4.5 w-4.5 shrink-0 text-red-600 dark:text-red-400" />
          <div className="space-y-0.5">
            <p className="font-bold">{flag.label}</p>
            <p className="text-[11px] text-red-700 dark:text-red-400 leading-normal">{flag.action}</p>
            <p className="text-[9px] text-red-500 dark:text-red-500 font-mono italic">Fuente: {flag.source}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
