const swc = {
  jsc: {
    parser: { syntax: "typescript", tsx: true },
    transform: { react: { runtime: "automatic" } },
  },
};

export default {
  testEnvironment: "jsdom",
  roots: ["<rootDir>/src"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  transform: { "^.+\\.(t|j)sx?$": ["@swc/jest", swc] },
  moduleNameMapper: { "\\.css$": "<rootDir>/jest.style.cjs" },
};
