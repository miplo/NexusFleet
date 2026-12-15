import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // V0.4.3 : jsdom par défaut pour les tests de composants DOM (focus ModalDialog).
    // Les suites lib/ étant agnostiques à l'environnement, elles tournent aussi sous jsdom.
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // Node 26 : pools forks/threads (IPC) et vmThreads multi-workers perdent les
    // suites collectées (« No test suite found », même sur une sonde minimale).
    // vmThreads mono-thread est la configuration fiable ici (lancement direct ou npm).
    pool: "vmThreads",
    poolOptions: { vmThreads: { singleThread: true } },
  },
});
