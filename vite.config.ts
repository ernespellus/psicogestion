import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        // Multi-entry: `portal.html` (PSI-25) es un bundle React aislado, fuera
        // del shell autenticado — no debe arrastrar App.tsx/supabaseClient/sync.
        input: {
          main: path.resolve(__dirname, 'index.html'),
          portal: path.resolve(__dirname, 'portal.html'),
        },
        output: {
          // Separa las librerías pesadas en chunks propios para que no inflen
          // el bundle inicial y se carguen solo cuando la vista las necesita.
          manualChunks: {
            pdf: ['jspdf', 'html2canvas'],
            xlsx: ['xlsx-populate'],
            tiptap: [
              '@tiptap/react',
              '@tiptap/starter-kit',
              '@tiptap/extension-table',
              '@tiptap/extension-table-cell',
              '@tiptap/extension-table-header',
              '@tiptap/extension-table-row',
            ],
            docx: ['mammoth'],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
