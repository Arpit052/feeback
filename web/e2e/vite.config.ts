// Builds the app with the in-memory chain, for the browser tests.
import { fileURLToPath } from "node:url";
const here = (f: string) => fileURLToPath(new URL(f, import.meta.url));

export default {
  root: here(".."),
  base: "./",
  resolve: {
    alias: [
      { find: /^(\.\.\/|\.\/)chain\.ts$/, replacement: here("./mock-chain.ts") },
      { find: /^(\.\.\/|\.\/)deployment\.json$/, replacement: here("./deployment.json") },
    ],
  },
  build: { outDir: here("../dist-e2e"), emptyOutDir: true },
  preview: { port: 4190, strictPort: true },
};
