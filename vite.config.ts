import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),

  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },

  server: {
    host: true,          // 0.0.0.0 is fine; 'true' also works and is clearer
    port: 8080,          // keep your port if you like
    // ✅ Add this: paste the EXACT host from the error message
    // e.g. "0869f175-d9a2-43d9-9fe4-5a7c...-riker.replit.dev"
    allowedHosts: [
      "0869f175-d9a2-43d9-9fe4-5a7c...-riker.replit.dev"
    ],
    // (Alternative for dev only) allow everything:
    // allowedHosts: true,

    // Replit sometimes needs explicit secure HMR:
    // hmr: { protocol: "wss", clientPort: 443 }
  },

  // If you ever use `vite preview`, allow the host there too
  preview: {
    allowedHosts: [
      "0869f175-d9a2-43d9-9fe4-5a7c...-riker.replit.dev"
    ],
  },
}));
