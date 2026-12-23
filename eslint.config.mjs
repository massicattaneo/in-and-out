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
      "apps/web/src/server.ts",
      "apps/web/src/unified.ts",
      "apps/web/src/generateSitemap.ts",
      "apps/web/src/webRoutes.ts",
      "apps/web/src/ssrCache.ts",
      "apps/web/e2e/**/*.ts",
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
  // Section 1.1: Pure domain modules have zero dependencies on infrastructure, frameworks, or I/O.
  {
    files: [
      "packages/domain/src/schemas/**/*.ts",
      "packages/domain/src/pricing/**/*.ts",
      "packages/domain/src/scheduling/**/*.ts",
      "packages/domain/src/formatting/**/*.ts",
      "packages/domain/src/security/**/*.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "mongodb", message: "packages/domain must remain infrastructure-agnostic." },
            { name: "hono", message: "packages/domain must not depend on HTTP frameworks." },
            { name: "solid-js", message: "packages/domain must not depend on UI frameworks." },
            { name: "better-auth", message: "packages/domain must not depend on auth adapters." },
            { name: "nodemailer", message: "packages/domain must not depend on mailers." },
            { name: "imapflow", message: "packages/domain must not depend on mailers." },
            { name: "pdfkit", message: "packages/domain must not depend on PDF/filesystem I/O." },
            { name: "pdf-lib", message: "packages/domain must not depend on PDF/filesystem I/O." },
            { name: "basic-ftp", message: "packages/domain must not depend on FTP I/O." },
            { name: "fs", message: "packages/domain must not perform filesystem I/O." },
            { name: "node:fs", message: "packages/domain must not perform filesystem I/O." },
            {
              name: "node:fs/promises",
              message: "packages/domain must not perform filesystem I/O.",
            },
            { name: "@in-and-out/server", message: "Dependencies must point strictly inward." },
          ],
          patterns: [
            {
              group: [
                "hono/*",
                "solid-js/*",
                "@tauri-apps/*",
                "better-auth/*",
                "@in-and-out/server/*",
              ],
              message: "Pure domain modules cannot depend on outer-layer frameworks or adapters.",
            },
          ],
        },
      ],
    },
  },
  // Section 1.1: Shared UI packages must remain SSR-safe, Tauri-agnostic, and free of server runtime imports.
  {
    files: ["packages/ui/src/**/*.{ts,tsx}", "packages/customer-ui/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "mongodb", message: "Shared UI packages cannot import database drivers." },
            { name: "hono", message: "Shared UI packages cannot import server frameworks." },
            {
              name: "@in-and-out/server",
              message: "Shared UI packages cannot import server runtime code.",
            },
          ],
          patterns: [
            { group: ["@tauri-apps/*"], message: "Shared UI packages must remain Tauri-agnostic." },
            {
              group: ["@in-and-out/server/*"],
              message: "Shared UI packages cannot import server runtime code.",
            },
          ],
        },
      ],
    },
  },
  // Section 1.1: packages/api-client may only import server routers via TypeScript `import type`.
  {
    files: ["packages/api-client/src/**/*.ts"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@in-and-out/server",
              message: "Import AppRouter/server routers using `import type` only.",
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ["@in-and-out/server/*"],
              message: "Import server types using `import type` only.",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  // Section 1.1: Client apps must not import server runtime code (use @in-and-out/api-client).
  {
    files: [
      "apps/mobile/src/**/*.{ts,tsx}",
      "apps/center/src/**/*.{ts,tsx}",
      "apps/worker/src/**/*.{ts,tsx}",
      "apps/admin/src/**/*.{ts,tsx}",
      "apps/web/src/**/*.{ts,tsx}",
    ],
    ignores: ["apps/web/src/unified.ts", "apps/web/src/generateSitemap.ts"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@in-and-out/server",
              message:
                "Client bundles must not import server runtime code; use @in-and-out/api-client or `import type`.",
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ["@in-and-out/server/*"],
              message:
                "Client bundles must not import server runtime code; use @in-and-out/api-client or `import type`.",
              allowTypeImports: true,
            },
          ],
        },
      ],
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
  // Section 1.3: Clean Code size, nesting, parameter, and complexity budgets (production code).
  {
    files: ["apps/*/src/**/*.ts", "packages/*/src/**/*.ts"],
    ignores: [
      "**/*.test.ts",
      "**/*.spec.ts",
      "**/*.d.ts",
      "apps/*/src/**/i18n*.ts",
      "packages/*/src/**/i18n*.ts",
      "packages/customer-ui/src/desktop/mockCatalog.ts",
      "packages/customer-ui/src/desktop/galleryCatalog.ts",
    ],
    rules: {
      "max-lines": ["error", { max: 350, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": [
        "error",
        { max: 60, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      complexity: ["error", 12],
      "max-depth": ["error", 3],
      "max-params": ["error", 4],
    },
  },
  {
    files: ["apps/*/src/**/*.tsx", "packages/*/src/**/*.tsx"],
    ignores: ["**/*.test.tsx", "**/*.spec.tsx", "packages/customer-ui/src/desktop/i18n.tsx"],
    rules: {
      "max-lines": ["error", { max: 350, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": [
        "error",
        { max: 150, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      complexity: ["error", 15],
      "max-depth": ["error", 3],
      "max-params": ["error", 4],
    },
  },
  eslintConfigPrettier,
);
