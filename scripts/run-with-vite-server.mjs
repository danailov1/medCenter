import { spawn } from "node:child_process";
import http from "node:http";
import https from "node:https";
import process from "node:process";

const serverCommand = String(process.env.SERVER_CMD || "").trim();
const serverUrl = String(process.env.SERVER_URL || "http://127.0.0.1:5173").trim();
const testCommand = String(process.env.TEST_CMD || "").trim();
const timeoutMs = Number.parseInt(process.env.SERVER_TIMEOUT_MS || "120000", 10);

if (!serverCommand || !testCommand) {
  console.error("Missing SERVER_CMD or TEST_CMD.");
  process.exit(1);
}

function requestUrl(url) {
  const transport = url.startsWith("https://") ? https : http;

  return new Promise((resolve, reject) => {
    const request = transport.get(url, (response) => {
      response.resume();
      if ((response.statusCode || 500) < 500) {
        resolve();
        return;
      }

      reject(new Error(`Unexpected status ${response.statusCode}`));
    });

    request.on("error", reject);
  });
}

async function waitForServer(url, timeout) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      await requestUrl(url);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  throw new Error(`Timed out waiting for ${url}`);
}

function killServer(serverProcess) {
  if (!serverProcess || serverProcess.killed) {
    return;
  }

  try {
    process.kill(-serverProcess.pid, "SIGTERM");
  } catch {
    // Ignore shutdown races when the process is already gone.
  }
}

async function run() {
  const serverProcess = spawn(serverCommand, {
    shell: true,
    stdio: "inherit",
    detached: true,
    env: process.env,
  });
  let serverExitCode = null;

  const serverExitPromise = new Promise((resolve) => {
    serverProcess.once("exit", (code) => {
      serverExitCode = code ?? 1;
      resolve(serverExitCode);
    });
  });

  try {
    await Promise.race([
      waitForServer(serverUrl, timeoutMs),
      serverExitPromise.then((code) => {
        throw new Error(`Server exited before becoming ready (exit code ${code}).`);
      }),
    ]);

    const exitCode = await new Promise((resolve) => {
      const testProcess = spawn(testCommand, {
        shell: true,
        stdio: "inherit",
        env: process.env,
      });

      testProcess.on("exit", (code) => {
        resolve(code ?? 1);
      });
    });

    process.exitCode = exitCode;
  } finally {
    killServer(serverProcess);
    await serverExitPromise.catch(() => {
      // Ignore shutdown races while cleaning up the detached server process.
    });
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
