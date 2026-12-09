import eslint from "@eslint/js";
import ts from "typescript-eslint";
export default [
  {
    ignores: [
      ".github/modernize/**",
      ".cache/**",
      "**/dist/**",
      "**/.wrangler/**",
      "**/public/**",
      "test-results/**",
    ],
  },
  { files: ["**/*.ts", "**/*.tsx"], rules: eslint.configs.recommended.rules },
  ...ts.configs.recommended,
  {
    rules: { "no-undef": "off", "@typescript-eslint/no-explicit-any": "warn" },
  },
];
