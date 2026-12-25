// 013-plantillas-minimas: the built-in presets of the templates.
import { runRuleTests } from "../../application/queries/test-rules";
import { createVirtualPorts } from "../check/virtualPorts";
import { ConfigResolver } from "../config/ConfigResolver";

const resolve = (extendsName: string) => {
  const files = { ".devbooster/config.yaml": `schema: 1\nextends: devbooster:${extendsName}\n` };
  const ports = createVirtualPorts(files);
  return new ConfigResolver({ files: ports.files, reader: ports.reader!, toolVersion: "2.0.0" }).resolve("/repo", "/repo");
};

describe("013-plantillas-minimas presets", () => {
  it.each(["next", "react", "nest"])("RF-26.H1, RF-26.F1: every rule of %s fails and passes its own cases", async name => {
    const resolved = await resolve(name);
    expect(resolved.errors).toBeUndefined();
    const types = new Set(resolved.scopes![0].rules.map(r => r.rule.type));
    for (const type of ["folder-structure", "file-naming", "import-boundaries", "forbidden-code", "required-code", "env-declared", "env-secrets"])
      expect(types).toContain(type);
    const outcomes = await runRuleTests(resolved.scopes!, createVirtualPorts);
    expect(outcomes.filter(o => !o.ok)).toEqual([]);
    expect(outcomes.length).toBeGreaterThanOrEqual(14);
  });

  it.each(["react-next", "react-vite"])("RF-19.F1: %s is gone and the available ones are listed", async name => {
    const resolved = await resolve(name);
    const text = (resolved.errors ?? []).join("\n");
    for (const available of ["next", "react", "nest"]) expect(text).toContain(available);
  });
});
