import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { chessHarnessPlugin } from './server/viteHarnessPlugin.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), chessHarnessPlugin()],
});
