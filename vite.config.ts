import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' يخلّي الموقع يشتغل من أي مسار، ومنه GitHub Pages
export default defineConfig({
    base: './',
    plugins: [react()],
});
