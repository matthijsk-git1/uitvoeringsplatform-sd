import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Eén origin (ADR-0018): de devserver zet /auth en /api door naar de BFF. localhost:5173 is
// ook de redirect-URI van de client werkplek in Keycloak.
const bff = `http://127.0.0.1:${process.env['BFF_PORT'] ?? '3001'}`;
const server = { host: 'localhost', port: 5173, strictPort: true, proxy: { '/auth': bff, '/api': bff } };

export default defineConfig({
  plugins: [react()],
  server,
  // vite preview serveert de gebouwde werkplek op dezelfde manier (omgevingstest, browserdriver).
  preview: server,
  test: {
    environment: 'jsdom',
    // De NL DS-componenten importeren hun eigen CSS; Vite moet die verwerken, niet Node.
    server: { deps: { inline: [/@nl-design-system-candidate\//] } },
  },
});
