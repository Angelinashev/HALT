import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "coverage/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Правила шарів DDD: домен не залежить ні від чого зовнішнього, application — лише від домену.
  {
    files: ["src/**/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/infrastructure/**", "**/application/**", "**/presentation/**", "**/entrypoints/**"], message: "Доменний шар не може залежати від зовнішніх шарів (DDD)." }] },
      ],
      "no-restricted-globals": ["error", "chrome", "document", "window", "fetch"],
    },
  },
  {
    files: ["src/**/application/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/infrastructure/**", "**/presentation/**", "**/entrypoints/**"], message: "Application залежить лише від домену та портів." }] },
      ],
      "no-restricted-globals": ["error", "chrome", "document", "window", "fetch"],
    },
  },
);
