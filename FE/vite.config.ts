import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Fixed port: both backends allow this origin via CORS_ORIGIN in BE/.env
    port: 5173,
    strictPort: true,
    // Lets the app call the Node backend through Vite itself, so a phone on the same Wi-Fi only needs this one
    // address (no CORS). Used when VITE_NODE_API_URL is empty; start Vite with --host to open it to the network.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
