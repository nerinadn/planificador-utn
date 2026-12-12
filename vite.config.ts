/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: GitHub Pages sirve el sitio en /planificador-utn/
export default defineConfig({
  base: '/planificador-utn/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
