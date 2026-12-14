import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import solid from "eslint-plugin-solid/configs/typescript";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.output/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
      ".deploy-evennode/**",
      "apps/*/src-tauri/target/**",
      "apps/*/src-tauri/gen/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: [
      "apps/server/**/*.{ts,mts}",
      "packages/domain/**/*.ts",
      "packages/api-client/**/*.ts",
      "scripts/**/*.{js,mjs,ts,mts}",
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: [
      "apps/web/**/*.{ts,tsx}",
      "apps/mobile/**/*.{ts,tsx}",
      "apps/center/**/*.{ts,tsx}",
      "apps/worker/**/*.{ts,tsx}",
      "apps/admin/**/*.{ts,tsx}",
      "packages/ui/**/*.{ts,tsx}",
      "packages/customer-ui/**/*.{ts,tsx}",
    ],
    ...solid,
    languageOptions: {
      ...solid.languageOptions,
      globals: {
        ...globals.browser,
      },
    },
  },
  {
    files: ["apps/web/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
  eslintConfigPrettier,
);
