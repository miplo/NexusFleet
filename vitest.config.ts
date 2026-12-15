import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // V1.1.1 : jsdom global casse la collecte de TOUTES les suites en pool mono-thread
    // sur Node 26 (« No test suite found », vérifié : 0 test collecté). Environnement
    // par défaut "node" ; la seule suite DOM (ModalDialog.test.tsx) déclare
    // `// @vitest-environment jsdom` en tête de fichier.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // Node 26 : le pool vmThreads perd les suites collectées (« No test suite found »)
    // quand Vitest est lancé via `npm run test` (vérifié : vmThreads mono-thread OK en
    // invocation directe, KO via npm). Le pool forks mono-fork passe dans les deux cas.
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
  },
});
