// 006: RF-11.H1, RF-11.E1, RF-11.F1 (structure of each template), RF-12.H1 (names) — built-in presets are data, never code.
export interface PresetDocument {
  schema: 1;
  rules: Array<Record<string, unknown>>;
}

const structure = (
  id: string,
  folder: string,
  require: string[],
  files: Record<string, string>,
  missing: Record<string, string>
) => ({
  id,
  type: "folder-structure",
  folders: [folder],
  require,
  tests: [
    {
      name: "una carpeta sin los archivos de entrada falla",
      files: missing,
      expect: [{ file: folder, line: 1 }],
    },
    { name: "una carpeta con los archivos de entrada pasa", files, expect: [] },
  ],
});

export const BUILTIN_PRESETS: Record<string, PresetDocument> = {
  react: {
    schema: 1,
    rules: [
      structure(
        "react-structure",
        "src",
        ["main.js"],
        { "src/main.js": "export {};" },
        { "src/App.js": "export {};" }
      ),
    ],
  },
  "react-next": {
    schema: 1,
    rules: [
      structure(
        "react-next-structure",
        "app",
        ["layout.tsx", "page.tsx"],
        { "app/layout.tsx": "export {};", "app/page.tsx": "export {};" },
        { "app/page.tsx": "export {};" }
      ),
    ],
  },
  "react-vite": {
    schema: 1,
    rules: [
      structure(
        "react-vite-structure",
        "src",
        ["main.jsx"],
        { "src/main.jsx": "export {};" },
        { "src/App.jsx": "export {};" }
      ),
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
