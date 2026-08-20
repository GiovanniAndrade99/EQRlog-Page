import { defineConfig } from "vitest/config";
import path from "node:path";

// Espelha os path aliases do tsconfig.json — o Vitest (via Vite) nao le
// "paths" do tsconfig automaticamente, entao precisamos declarar aqui tambem.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
  },
  resolve: {
    alias: {
      "@domain": path.resolve(__dirname, "src/domain"),
      "@application": path.resolve(__dirname, "src/application"),
      "@infrastructure": path.resolve(__dirname, "src/infrastructure"),
      "@interfaces": path.resolve(__dirname, "src/interfaces"),
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
});
