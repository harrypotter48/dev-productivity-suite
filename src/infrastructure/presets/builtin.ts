// 006: RF-11.H1, RF-11.E1, RF-11.F1 (structure of each template), RF-12.H1 (names) — built-in presets are data, never code.
export interface PresetDocument {
  schema: 1;
  rules: Array<Record<string, unknown>>;
}

type Files = Record<string, string>;

// Each rule carries one failing and one passing case for `test-rules`.
const rule = (
  body: Record<string, unknown>,
  bad: Files,
  expected: string,
  good: Files
) => ({
  ...body,
  tests: [
    { name: "falla", files: bad, expect: [{ file: expected, line: 1 }] },
    { name: "pasa", files: good, expect: [] },
  ],
});

const TESTS = ["**/*.test.*", "**/*.spec.*"];

const structure = (
  id: string,
  folder: string,
  require: string[],
  good: Files,
  bad: Files
) =>
  rule(
    { id, type: "folder-structure", folders: [folder], require },
    bad,
    folder,
    good
  );

const naming = (id: string, include: string, patterns: string[], ok: string) =>
  rule(
    { id, type: "file-naming", include: [include], exclude: TESTS, patterns },
    { [include.replace("**", "bad-name.tsx")]: "export {};" },
    include.replace("**", "bad-name.tsx"),
    { [include.replace("**", ok)]: "export {};" }
  );

// RF-26: every variable read by the code is declared, and the example file has no real secret.
const environment = (
  sourceDirs: string[],
  variable: string,
  read: string,
  readers: string[] = []
) => {
  const config = {
    manifest: "config/env-manifest.txt",
    columns: ["name", "required", "phase", "secret", "placeholders", "service"],
    sourceDirs,
    readers,
    // `compose` is demanded by the schema; these two rules never read it.
    environments: [
      {
        name: "local",
        compose: "compose.yaml",
        example: ".env.example",
        services: {},
      },
    ],
  };
  const manifest = `${variable}|-|runtime|no|-|-\n`;
  const source = `${sourceDirs[sourceDirs.length - 1]}/a.ts`;
  const others = Object.fromEntries(
    sourceDirs.map(dir => [`${dir}/b.ts`, "export {};"])
  );
  const project = (code: string, example: string): Files => ({
    ...others,
    "config/env-manifest.txt": manifest,
    ".env.example": example,
    [source]: code,
  });
  return [
    rule(
      { id: "env-declared", type: "env-declared", ...config },
      project(read.replace(variable, "OTHER_VALUE"), ""),
      source,
      project(read, "")
    ),
    rule(
      { id: "env-secrets", type: "env-secrets", ...config },
      project(read, "API_KEY=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8\n"),
      ".env.example",
      project(read, `${variable}=your-value\n`)
    ),
  ];
};

const configOnly = (
  member: string,
  dirs: string | [string, ...string[]],
  read: string,
  extension = "ts"
) => {
  // RF-26.H1: environment reads are only allowed in src/config.
  const all = typeof dirs === "string" ? [dirs] : dirs;
  const dir = all[0];
  return rule(
    {
      id: "env-in-config",
      type: "forbidden-code",
      include: all.map(d => `${d}/**`),
      exclude: ["src/config/**", ...TESTS],
      forbid: { member: [member] },
    },
    { [`${dir}/a.${extension}`]: read },
    `${dir}/a.${extension}`,
    { [`src/config/env.${extension}`]: read }
  );
};

const layers = (id: string, to: string[], specifier: string) =>
  rule(
    {
      id,
      type: "import-boundaries",
      from: ["src/config/**", "src/lib/**"],
      to,
    },
    {
      "src/config/a.ts": `import "${specifier}";`,
      [`${specifier.slice(3)}.ts`]: "",
    },
    "src/config/a.ts",
    { "src/config/a.ts": "export {};" }
  );

const imports = (id: string, include: string, file: string, module: string) =>
  rule(
    {
      id,
      type: "required-code",
      include: [include],
      require: { import: [module] },
    },
    { [file]: "export {};" },
    file,
    { [file]: `import "${module}";` }
  );

export const BUILTIN_PRESETS: Record<string, PresetDocument> = {
  next: {
    schema: 1,
    rules: [
      structure(
        "next-app",
        "app",
        ["layout.tsx", "page.tsx"],
        { "app/layout.tsx": "export {};", "app/page.tsx": "export {};" },
        { "app/page.tsx": "export {};" }
      ),
      structure(
        "next-src",
        "src",
        ["config/"],
        { "src/config/env.ts": "export {};" },
        { "src/a.ts": "export {};" }
      ),
      naming(
        "component-names",
        "src/components/**",
        ["[A-Z]*.tsx", "index.ts"],
        "Card.tsx"
      ),
      layers("layers", ["app/**", "src/components/**"], "../components/Card"),
      configOnly("process.env.*", ["app", "src"], "process.env.A;"),
      imports(
        "layout-styles",
        "app/layout.tsx",
        "app/layout.tsx",
        "./globals.css"
      ),
      ...environment(
        ["app", "src"],
        "NEXT_PUBLIC_APP_NAME",
        "process.env.NEXT_PUBLIC_APP_NAME;"
      ),
    ],
  },
  react: {
    schema: 1,
    rules: [
      structure(
        "react-src",
        "src",
        ["main.tsx", "config/"],
        { "src/main.tsx": "export {};", "src/config/env.ts": "export {};" },
        { "src/main.tsx": "export {};" }
      ),
      naming(
        "component-names",
        "src/components/**",
        ["[A-Z]*.tsx", "index.ts"],
        "Card.tsx"
      ),
      layers(
        "layers",
        ["src/App.tsx", "src/components/**"],
        "../components/Card"
      ),
      configOnly("import.meta.env.*", "src", "import.meta.env.VITE_A;"),
      imports("main-styles", "src/main.tsx", "src/main.tsx", "./index.css"),
      ...environment(["src"], "VITE_APP_TITLE", 'env("VITE_APP_TITLE");', [
        "env",
      ]),
    ],
  },
  nest: {
    schema: 1,
    rules: [
      structure(
        "nest-src",
        "src",
        ["main.ts", "app.module.ts", "config/", "health/"],
        {
          "src/main.ts": "export {};",
          "src/app.module.ts": "export {};",
          "src/config/env.ts": "export {};",
          "src/health/health.module.ts": "export {};",
        },
        {
          "src/main.ts": "export {};",
          "src/app.module.ts": "export {};",
          "src/config/env.ts": "export {};",
        }
      ),
      naming(
        "health-names",
        "src/health/**",
        ["*.controller.ts", "*.module.ts", "*.service.ts"],
        "health.service.ts"
      ),
      layers("layers", ["src/health/**", "src/app.module.ts"], "../health/a"),
      configOnly("process.env.*", "src", "process.env.PORT;"),
      imports(
        "module-imports",
        "src/**/*.module.ts",
        "src/a.module.ts",
        "@nestjs/common"
      ),
      ...environment(["src"], "PORT", "process.env.PORT;"),
    ],
  },
  // 009: RF-2.H1 — the CDK safety rule with the thresholds of the owner; it needs no test cases (the rule runs the synthesis).
  cdk: {
    schema: 1,
    rules: [
      {
        id: "cdk-safety",
        type: "cdk-template",
        timeout: 180,
        "stack-warn": 400,
        "stack-block": 480,
      },
    ],
  },
};
