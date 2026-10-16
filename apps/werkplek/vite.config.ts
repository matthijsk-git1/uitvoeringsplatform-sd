import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // De NL DS-componenten importeren hun eigen CSS; Vite moet die verwerken, niet Node.
    server: { deps: { inline: [/@nl-design-system-candidate\//] } },
  },
});
