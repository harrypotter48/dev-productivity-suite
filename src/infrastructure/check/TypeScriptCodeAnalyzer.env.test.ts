import { TypeScriptCodeAnalyzer } from "./TypeScriptCodeAnalyzer.js";

const analyzer = new TypeScriptCodeAnalyzer();
const facts = async (text: string) => {
  const result = await analyzer.analyze("x.ts", text);
  if (result.error !== undefined) throw new Error(result.error);
  return result.facts;
};

describe("004-check-integrated-rules", () => {
  describe("TypeScriptCodeAnalyzer environment facts", () => {
    it("RF-7.H1 (facts): destructuring of process.env and calls with a literal argument are facts", async () => {
      const f = await facts('const { NEW_THREE: renamed, PLAIN } = process.env;\nsettings.get<string>("NEW_FOUR");\nthis.settings.getOrThrow("NEW_FIVE");');
      expect(f.envDestructures).toEqual([{ name: "NEW_THREE", line: 1 }, { name: "PLAIN", line: 1 }]);
      expect(f.stringCalls).toEqual([
        { name: "settings.get", arg: "NEW_FOUR", line: 2 },
        { name: "this.settings.getOrThrow", arg: "NEW_FIVE", line: 3 },
      ]);
    });

    it("RF-7.H1 (members): process.env dot and bracket reads are members", async () => {
      const f = await facts('process.env.NEW_ONE;\nprocess.env["NEW_TWO"];');
      expect(f.members.map(m => m.name)).toEqual(expect.arrayContaining(["process.env.NEW_ONE", "process.env.NEW_TWO"]));
    });

    it("RF-8.H1 (facts): comments and strings produce no environment facts", async () => {
      const f = await facts('// settings.get("A_B")\nconst s = \'settings.get("C_D")\';');
      expect(f.stringCalls).toEqual([]);
      expect(f.envDestructures).toEqual([]);
    });

    it("RF-7.F1 (facts): a call whose first argument is not a literal is not a string call", async () => {
      const f = await facts("settings.get(name);");
      expect(f.stringCalls).toEqual([]);
    });

    it("RF-10.H1 (facts): an exported literal text is a fact, an exported call result is not", async () => {
      const f = await facts('export const VARIABLES = "a|b";\nexport const OTHER = build();\nexport const TPL = `plain`;');
      expect(f.exportedLiterals).toEqual([{ name: "VARIABLES", text: "a|b" }, { name: "TPL", text: "plain" }]);
    });

    it("RF-10.S1 (facts): a file that throws at runtime is analyzed without being executed", async () => {
      const f = await facts('throw Error("DO NOT EXECUTE"); export const VARIABLES = "v";');
      expect(f.exportedLiterals).toEqual([{ name: "VARIABLES", text: "v" }]);
    });
  });
});
