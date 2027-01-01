import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

export async function startReferenceServer(
  directory: string,
  { traceSharp = false } = {},
) {
  const preload = traceSharp
    ? [
        "--experimental-test-module-mocks",
        "--import",
        new URL("./trace-sharp.ts", import.meta.url).href,
      ]
    : [];
  const child = spawn(
    process.execPath,
    [...preload, fileURLToPath(new URL("./main.ts", import.meta.url))],
    {
      env: { ...process.env, CATALOG_DATA_DIR: directory, CATALOG_PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let diagnostic = "";
  child.stderr.on("data", (chunk) => {
    diagnostic += chunk;
  });
  let output = "";
  async function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const closed = once(child, "exit");
    child.kill("SIGTERM");
    const timeout = setTimeout(() => child.kill("SIGKILL"), 4000);
    try {
      await closed;
    } finally {
      clearTimeout(timeout);
    }
  }
  try {
    const port = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("La API no inició: " + diagnostic)),
        10_000,
      );
      child.on("error", reject);
      child.on("exit", () => reject(new Error("La API salió: " + diagnostic)));
      child.stdout.on("data", (chunk) => {
        output += chunk;
        const match = /Catalog API listening on (\d+)/.exec(output);
        if (match) {
          clearTimeout(timeout);
          resolve(match[1]);
        }
      });
      child.once("close", () => clearTimeout(timeout));
    });
    return { url: `http://127.0.0.1:${port}`, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
