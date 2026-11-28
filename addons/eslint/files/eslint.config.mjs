import react from "eslint-plugin-react";

export default [
  {
    ...react.configs.flat.recommended,
    files: ["**/*.{js,jsx}"],
    settings: { react: { version: "19.2" } },
  },
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: { globals: { document: "readonly" } },
  },
];
