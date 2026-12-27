/**
 * Runs a page's reproduction in clean containers and saves what it printed.
 *
 *   launch/repro/<slug>/repro.json   how to run it (Repro)
 *   launch/repro/<slug>/files/       every file the reader needs
 *   launch/repro/<slug>/run.json     what happened (Run); only this script writes it
 *
 * The network is only on while installing. The page shows these files and this
 * output as they are, so what a reader copies is what we ran.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Step { file: string; command: string }
export interface Repro {
  /** An image name, or "Dockerfile" to build the one in files/. */
  image: string;
  install: string;
  /** Prints one "Name version" line for everything the two scripts ran on. Other versions belong in cases. */
  versions: string;
  /** Files the reader must see to follow the scripts. The rest are under "Run it yourself". */
  show?: string[];
  /** What else was running, as a sentence. */
  note?: string;
  /** What a reader might assume we covered and we didn't: "Deno, esbuild plugins". */
  notTested?: string;
  /** Image of a server the runs talk to on localhost. */
  service?: string;
  /** The port it listens on, for the command that starts it on a reader's machine. */
  servicePort?: number;
  fails: Step;
  works: Step;
  /** Prints one JSON Case per line. */
  cases?: Step;
}
/** One more call we made, on one version, and what it gave. */
export interface Case { on: string; call: string; result: string }
export interface Output { output: string; exitCode: number }
export interface Run {
  ranAt: string;
  /** Hash of repro.json and files/, so edited code can't keep old output. */
  inputs: string;
  versions: string[];
  fails: Output;
  works: Output;
  cases: Case[];
}

export const reproFiles = (dir: string): string[] => readdirSync(join(dir, "files")).sort();

export function inputsHash(dir: string): string {
  const h = createHash("sha256").update(readFileSync(join(dir, "repro.json")));
  for (const f of reproFiles(dir)) h.update(`\0${f}\0`).update(readFileSync(join(dir, "files", f)));
  return h.digest("hex").slice(0, 16);
}

export function reproduce(dir: string): Run {
  const spec = JSON.parse(readFileSync(join(dir, "repro.json"), "utf8")) as Repro;
  const work = mkdtempSync(join(tmpdir(), "errscout-run-"));
  let service = "";
  let image = spec.image;
  const step = (command: string, network: string): Output => {
    const r = spawnSync("docker", [
      "run", "--rm", "--init", "--network", network, "--memory", "1g", "--cpus", "2", "--pids-limit", "256",
      "--user", `${process.getuid!()}:${process.getgid!()}`, "-e", "HOME=/work", "-e", "npm_config_update_notifier=false",
      "-v", `${work}:/work`, "-w", "/work",
      // Some images print warnings of their own from their entrypoint, and those would end up in the saved output.
      "--entrypoint", "sh", image, "-c", `exec 2>&1\n${command}`,
    ], { encoding: "utf8", timeout: 300_000 });
    if (r.error) throw r.error;
    return { output: r.stdout, exitCode: r.status ?? -1 };
  };
  const must = (command: string, network: string): string => {
    const r = step(command, network);
    if (r.exitCode !== 0) throw new Error(`${command}: exit ${r.exitCode}\n${r.output}`);
    return r.output;
  };
  try {
    cpSync(join(dir, "files"), work, { recursive: true });
    if (image === "Dockerfile") image = execFileSync("docker", ["build", "-q", work], { encoding: "utf8", timeout: 300_000 }).trim();
    must(spec.install, "bridge");
    let network = "none";
    if (spec.service) {
      service = execFileSync("docker", ["run", "-d", "--rm", "--network", "none", "--memory", "1g", spec.service], { encoding: "utf8" }).trim();
      network = `container:${service}`;
      execFileSync("sleep", ["2"]);
    }
    const lines = (s: string): string[] => s.split("\n").filter((l) => l.trim());
    const run: Run = {
      ranAt: new Date().toISOString(),
      inputs: inputsHash(dir),
      versions: lines(must(spec.versions, network)),
      fails: step(spec.fails.command, network),
      works: step(spec.works.command, network),
      cases: spec.cases ? lines(must(spec.cases.command, network)).map((l) => JSON.parse(l) as Case) : [],
    };
    writeFileSync(join(dir, "run.json"), `${JSON.stringify(run, null, 2)}\n`);
    return run;
  } finally {
    if (service) execFileSync("docker", ["stop", "-t", "1", service], { stdio: "ignore" });
    rmSync(work, { recursive: true, force: true });
  }
}
