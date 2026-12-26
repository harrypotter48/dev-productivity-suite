import { loadEnv } from "./env";

describe("loadEnv", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it("uses the defaults when nothing is set", () => {
    delete process.env.PORT;
    delete process.env.NODE_ENV;
    expect(loadEnv()).toEqual({ port: 3000, nodeEnv: "development" });
  });

  it("names the invalid variable without its value", () => {
    process.env.PORT = "secret-value";
    expect(() => loadEnv()).toThrow(/PORT/);
    expect(() => loadEnv()).not.toThrow(/secret-value/);
  });

  it.each(["0", "70000"])("rejects the port %s", (port) => {
    process.env.PORT = port;
    expect(() => loadEnv()).toThrow(/PORT/);
  });

  it("rejects an unknown NODE_ENV", () => {
    delete process.env.PORT;
    process.env.NODE_ENV = "staging";
    expect(() => loadEnv()).toThrow(/NODE_ENV/);
  });
});
