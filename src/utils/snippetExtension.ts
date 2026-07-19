/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * TipTap extension for snippet expansion.
 * Listens for "/trigger " and expands to the full snippet content.
 */

import { Extension } from "@tiptap/core";
import type { Snippet } from "./snippets";
import { DEFAULT_SNIPPETS } from "./snippets";

export const SnippetExtension = (snippets: Snippet[]) =>
  Extension.create({
    name: "snippet",

    addKeyboardShortcuts() {
      return {
        Space: ({ editor }) => {
          const { from } = editor.state.selection;
          const textBefore = editor.state.doc.textBetween(
            Math.max(0, from - 20),
            from,
            "\n",
          );

          // Buscar el trigger más reciente
          let matched: Snippet | null = null;
          let triggerStart = -1;

          for (const s of snippets) {
            const idx = textBefore.lastIndexOf(s.trigger);
            if (idx !== -1) {
              const after = textBefore.slice(idx + s.trigger.length);
              if (after === "" || /^\s/.test(after)) {
                // Tomar el último (más cercano al cursor)
                triggerStart = Math.max(0, from - 20) + idx;
                matched = s;
              }
            }
          }

          if (matched && triggerStart >= 0) {
            const tr = editor.state.tr;
            tr.delete(triggerStart, from);
            tr.insertText(matched.content, triggerStart);
            editor.view.dispatch(tr);
            return true;
          }

          return false;
        },
      };
    },
  });
