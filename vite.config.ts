import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/',
  server: {
    fs: {
      // Preserve Vite's deny list and protect the local Sheets service account.
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.auth/**', '**/local-videos/**', 'google-sheets.json'],
    },
  },
  plugins: [react(), tailwindcss()],
});
