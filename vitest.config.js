import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig({ plugins:[react()], resolve:{alias:{"@":fileURLToPath(new URL("./src",import.meta.url))}}, test:{environment:"jsdom",environmentMatchGlobs:[["supabase/**","node"]],setupFiles:["./src/test/setup.js"], include:["src/**/*.{test,spec}.{js,jsx,ts,tsx}","supabase/functions/**/*.{test,spec}.ts"]} });
