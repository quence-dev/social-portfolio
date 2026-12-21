import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/',
  server: {
    fs: {
      // Preserve Vite's deny list and protect the local Sheets service account.
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/.auth/**', '**/local-videos/**', 'google-sheets.json'],
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /node_modules[\\/](react|react-dom)[\\/]/ },
            { name: 'gallery-data', test: /src[\\/]data[\\/]gallery\.generated\.json$/ },
          ],
        },
      },
    },
  },
  plugins: [react()],
});
