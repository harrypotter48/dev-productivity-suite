import { YamlComposeParser } from "./YamlComposeParser.js";

const parser = new YamlComposeParser();

describe("004-check-integrated-rules", () => {
  describe("YamlComposeParser", () => {
    it("RF-12.E1 (map and merge): a mapping with anchors and a merge key lists its variables", () => {
      const services = parser.parse("x-env: &base\n  API_TOKEN: ${TOKEN}\nservices:\n  backend-qa:\n    environment:\n      <<: *base\n");
      expect(services["backend-qa"]).toEqual({ envKeys: ["API_TOKEN"], hasEnvFile: false });
    });

    it("RF-12.E1 (list): a list of NAME=value and bare names lists its variables", () => {
      const services = parser.parse("services:\n  api:\n    environment:\n      - A_ONE=1\n      - A_TWO\n");
      expect(services.api.envKeys).toEqual(["A_ONE", "A_TWO"]);
    });

    it("RF-12.E1 (flow): the flow form is read", () => {
      expect(parser.parse("services: {api: {environment: [API_TOKEN]}}").api.envKeys).toEqual(["API_TOKEN"]);
    });

    it("RF-12.E2 (env_file forms): a string, a list and a path object count; an empty value does not", () => {
      const services = parser.parse(
        "services:\n  a: {env_file: .env}\n  b: {env_file: [.env]}\n  c: {env_file: [{path: .env}]}\n  d: {env_file: []}\n  e: {env_file: ''}\n  f: {}\n"
      );
      expect(["a", "b", "c", "d", "e", "f"].map(name => services[name].hasEnvFile)).toEqual([true, true, true, false, false, false]);
    });

    it("RF-14.F1 (parser): malformed YAML is an error without the YAML text", () => {
      expect(() => parser.parse("services: [broken")).toThrow(/Compose/);
    });

    it("RF-14.S1 (parser): the error never contains the YAML source", () => {
      const secret = "never-print-this-secret";
      let message = "";
      try {
        parser.parse(`services: [${secret}`);
      } catch (error) {
        message = String(error);
      }
      expect(message).not.toContain(secret);
    });

    it("RF-14.F1 (shape): a document without services is an error", () => {
      expect(() => parser.parse("version: '3'")).toThrow(/Compose/);
    });
  });
});
