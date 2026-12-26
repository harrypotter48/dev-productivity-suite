// 013-plantillas-minimas: options of a new project.
import { normalizeConfig } from "./options";

const errorsOf = (raw: unknown): string => {
  const result = normalizeConfig(raw);
  return result.errors ? result.errors.join("\n") : "";
};

const configOf = (raw: unknown) => {
  const result = normalizeConfig(raw);
  if (!result.config) throw new Error(result.errors.join("\n"));
  return result.config;
};

describe("013-plantillas-minimas options", () => {
  it.each(["next", "react", "nest"])("RF-1.H1: %s is accepted", template => {
    expect(configOf({ template }).template).toBe(template);
  });

  it("RF-1.F1, RF-1.S1: unknown or path-like templates are errors", () => {
    expect(errorsOf({ template: "angular" })).toContain("angular");
    expect(errorsOf({ template: "../x" })).toContain("../x");
  });

  it("RF-2.H1, RF-2.E1: old names say the new one", () => {
    expect(errorsOf({ template: "react-next" })).toContain("'next'");
    expect(errorsOf({ template: "react-vite" })).toContain("'react'");
    expect(errorsOf({ template: "basic-web" })).toContain("'next'");
  });

  it("RF-8.E1, RF-24.H1: what is not mentioned stays on", () => {
    const { sections } = configOf({ template: "next" });
    expect(sections.linting).toEqual({ enabled: true, tools: ["eslint", "prettier"] });
    expect(sections.testing.enabled).toBe(true);
    expect(sections.typecheck?.enabled).toBe(true);
    expect(sections.checks?.enabled).toBe(true);
    expect(sections.git.init).toBe(true);
  });

  it("RF-9.H1: each option can be turned off", () => {
    const { sections } = configOf({
      template: "next",
      sections: {
        linting: { tools: ["prettier"] },
        testing: { enabled: false },
        typecheck: { enabled: false },
        checks: { enabled: false },
      },
    });
    expect(sections.linting.tools).toEqual(["prettier"]);
    expect(sections.testing.enabled).toBe(false);
    expect(sections.typecheck?.enabled).toBe(false);
    expect(sections.checks?.enabled).toBe(false);
  });

  it("RF-9.F1: a value that is not true or false is an error", () => {
    expect(errorsOf({ template: "next", sections: { testing: { enabled: "no" } } })).toContain("testing.enabled");
  });

  it("RF-11.H1: an active deploy is rejected by name", () => {
    expect(errorsOf({ template: "next", sections: { deploy: { enabled: true, platform: "netlify" } } })).toContain("deploy");
  });

  it("RF-11.E1: retired sections turned off are accepted", () => {
    expect(errorsOf({ template: "next", sections: { deploy: { enabled: false }, cicd: { enabled: false } } })).toBe("");
  });

  it("RF-11.F1: every rejected option is named", () => {
    const text = errorsOf({
      template: "next",
      sections: { cicd: { enabled: true }, linting: { tools: ["stylelint"] }, testing: { framework: "vitest" } },
    });
    for (const name of ["cicd", "stylelint", "vitest"]) expect(text).toContain(name);
  });

  it("RF-11.S1: unknown keys are errors", () => {
    expect(errorsOf({ template: "next", sections: { docker: {} } })).toContain("docker");
    expect(errorsOf({ template: "next", extra: 1 })).toContain("extra");
    expect(errorsOf({ template: "next", sections: { git: { run: "x" } } })).toContain("git.run");
  });

  it("RF-10.H1: the commit message is kept", () => {
    expect(configOf({ template: "next", sections: { git: { firstCommitMessage: "hola" } } }).sections.git.firstCommitMessage).toBe("hola");
  });

  it("RF-11.S1: a file that is not an object is an error", () => {
    expect(errorsOf(null)).not.toBe("");
    expect(errorsOf([])).not.toBe("");
  });
});
