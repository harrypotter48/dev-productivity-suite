// 013-plantillas-minimas: project names and the commands shown at the end.
import { isValidProjectName } from "./name";
import { gitSteps, nextSteps, shellQuote } from "./next-steps";

describe("013-plantillas-minimas name and next steps", () => {
  it("RF-14.H1: a lowercase name with - and _ is valid", () => {
    expect(isValidProjectName("mi-app_2")).toBe(true);
  });

  it("RF-14.E1: 214 characters pass and 215 fail", () => {
    expect(isValidProjectName("a".repeat(214))).toBe(true);
    expect(isValidProjectName("a".repeat(215))).toBe(false);
  });

  it("RF-14.F1, RF-14.S1: invalid or hostile names fail", () => {
    for (const name of ["MiApp", "_app", "-a", "", ".", 'a"b', "a<b", "{{x}}", "a b"])
      expect(isValidProjectName(name)).toBe(false);
  });

  it("RF-18.H1: the steps show Node, Corepack and Yarn", () => {
    const text = nextSteps("/tmp/tienda").join("\n");
    for (const part of ["Node", "22", "corepack enable", "yarn install", "yarn dev"]) expect(text).toContain(part);
  });

  it("RF-18.E1, RF-23.H1, RF-23.E1: paths with spaces and quotes stay one literal", () => {
    expect(shellQuote("/tmp/mi app")).toBe("'/tmp/mi app'");
    expect(shellQuote("/tmp/o'k")).toBe(`'/tmp/o'\\''k'`);
    expect(nextSteps("/tmp/mi app").join("\n")).toContain("cd '/tmp/mi app'");
  });

  it("RF-23.S1: substitutions are inside single quotes", () => {
    const steps = gitSteps("/tmp/$(rm -rf x)", "`id`", true);
    expect(steps).toContain("cd '/tmp/$(rm -rf x)'");
    expect(steps).toContain("git commit -m '`id`'");
  });

  it("RF-27.E1: inside an outer repository there is no git init", () => {
    expect(gitSteps("/tmp/a", "m", false)).not.toContain("git init");
    expect(gitSteps("/tmp/a", "m", false)).toContain("git commit -m 'm' -- .");
  });
});
