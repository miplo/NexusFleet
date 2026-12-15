import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // Node 26 : pools forks/threads (IPC) et vmThreads multi-workers perdent les
    // suites collectées (« No test suite found », même sur une sonde minimale).
    // vmThreads mono-thread est la configuration fiable ici (lancement direct ou npm).
    pool: "vmThreads",
    poolOptions: { vmThreads: { singleThread: true } },
  },
});
