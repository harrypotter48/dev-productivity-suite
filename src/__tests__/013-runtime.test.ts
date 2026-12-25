// 013-plantillas-minimas: installs and runs a generated project. It uses the network and takes minutes, so it only
// runs with DEVBOOSTER_E2E=1 (the CI matrix). E2E_TEMPLATE and E2E_VARIANT pick the project; needs `yarn build`.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const template = process.env.E2E_TEMPLATE ?? "next";
const variant = process.env.E2E_VARIANT ?? "all";
const OFF = { enabled: false };
const VARIANTS: Record<string, Record<string, unknown>> = {
  all: {},
  none: { linting: OFF, testing: OFF, typecheck: OFF },
  "no-eslint": { linting: { tools: ["prettier"] } },
  "no-prettier": { linting: { tools: ["eslint"] } },
  "no-jest": { testing: OFF },
  "no-typecheck": { typecheck: OFF },
  "no-checks": { checks: OFF },
};
const runtime = process.env.DEVBOOSTER_E2E === "1" ? describe : describe.skip;
const cli = path.resolve(process.cwd(), "dist/main.js");

runtime(`013-plantillas-minimas runtime ${template} ${variant}`, () => {
  let base: string;
  let dir: string;
  // The DevBooster repository runs its tests with these; a generated project must not inherit them.
  const env = { ...process.env, NODE_OPTIONS: "", NODE_ENV: undefined, CI: "1" };
  const yarn = (...args: string[]) => spawnSync("yarn", args, { cwd: dir, env, encoding: "utf8" });
  const passes = (...args: string[]) => {
    const result = yarn(...args);
    expect(`${result.status} ${args.join(" ")}\n${result.status ? result.stdout + result.stderr : ""}`).toBe(`0 ${args.join(" ")}\n`);
  };
  const scripts = () => JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts;

  beforeAll(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-013-e2e-"));
    dir = path.join(base, "demo");
    const config = path.join(base, "config.json");
    fs.writeFileSync(config, JSON.stringify({ template, sections: VARIANTS[variant] }));
    execFileSync("node", [cli, "create", "project", dir, "-c", config, "-y"], { env, stdio: "pipe" });
    passes("install", "--no-immutable");
  }, 600_000);
  afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

  it("RF-3.H1, RF-3.E1: the declared tasks pass without edits", () => {
    for (const task of ["build", "lint", "typecheck", "test", "format:check"])
      if (scripts()[task]) passes(task);
  }, 600_000);

  it("RF-25.H1, RF-25.F1, RF-19.H1: check passes after installing and building", () => {
    const result = spawnSync("node", [cli, "check"], { cwd: dir, env, encoding: "utf8" });
    expect(`${result.status}\n${result.status ? result.stdout + result.stderr : ""}`).toBe("0\n");
  }, 120_000);

  it("RF-3.F1: a type error or a broken test really fails", () => {
    const source = path.join(dir, template === "nest" ? "src/main.ts" : "src/config/env.ts");
    if (scripts().typecheck) {
      const original = fs.readFileSync(source, "utf8");
      fs.appendFileSync(source, 'export const broken: number = "text";\n');
      expect(yarn("typecheck").status).not.toBe(0);
      fs.writeFileSync(source, original);
    }
    if (scripts().test) {
      fs.writeFileSync(path.join(dir, "src/broken.test.ts"), 'it("fails", () => expect(1).toBe(2));\n');
      if (template === "nest") fs.renameSync(path.join(dir, "src/broken.test.ts"), path.join(dir, "src/broken.spec.ts"));
      expect(yarn("test").status).not.toBe(0);
    }
  }, 600_000);

  const nest = template === "nest" ? it : it.skip;

  const start = (extra: Record<string, string>) =>
    spawn("node", ["dist/main.js"], { cwd: dir, env: { ...env, ...extra } });

  nest("RF-6.H1, RF-6.F1, RF-6.S1, RF-7.H1, RF-7.E1: it starts without .env and answers health", async () => {
    const server = start({ PORT: "3987" });
    try {
      let response: Response | undefined;
      for (let i = 0; i < 100 && !response; i++) {
        await new Promise(resolve => setTimeout(resolve, 200));
        response = await fetch("http://127.0.0.1:3987/health").catch(() => undefined);
      }
      expect(await response?.json()).toEqual({ status: "ok" });
      expect((await fetch("http://127.0.0.1:3987/nope")).status).toBe(404);
    } finally {
      server.kill();
    }
  }, 60_000);

  nest("RF-7.F1, RF-7.S1: an invalid PORT stops it, naming the variable and not the value", () => {
    const result = spawnSync("node", ["dist/main.js"], { cwd: dir, env: { ...env, PORT: "secret-value" }, encoding: "utf8", timeout: 30_000 });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("PORT");
    expect(result.stderr).not.toContain("secret-value");
  }, 60_000);
});
