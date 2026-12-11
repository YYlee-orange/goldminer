import { spawn } from "node:child_process";

const tasks = [
  ["@duel-miner/server", "start"],
  ["@duel-miner/client", "dev", ...process.argv.slice(2)],
];
const processes = tasks.map((args) =>
  spawn(process.execPath, [process.env.npm_execpath, "--filter", ...args], { stdio: "inherit" }));

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of processes) child.kill();
  process.exitCode = code;
}

for (const child of processes) child.on("exit", (code) => stop(code ?? 0));
for (const child of processes) child.on("error", (error) => { console.error(error.message); stop(1); });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop());
