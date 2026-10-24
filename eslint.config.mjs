import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import { dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(import.meta.url);

// Custom project rules that encode AGENTS.md: scripts in JSX, hydration
// hazards (impure render bodies), invalid a/button nesting.
const noRawScriptTag = require("./scripts/eslint-rules/no-raw-script-tag.cjs");

const eslintConfig = [...nextCoreWebVitals, ...nextTypescript, {
  // Scope the project rules to the extensions eslint-config-next registers its
  // plugins for (js/jsx/ts/tsx/mjs). Without this, bare .cjs files — which the
  // next configs do not cover — fail with "could not find plugin react-hooks"
  // and abort the whole `eslint .` run.
  files: ["**/*.{js,jsx,ts,tsx,mjs}"],
  plugins: {
    local: {
      rules: {
        "no-raw-script-tag": noRawScriptTag,
      },
    },
  },
  rules: {
    // ── Local guardrails (see AGENTS.md — Hydration & script safety) ──
    // Ban raw <script> in JSX except JSON-LD data blocks.
    "local/no-raw-script-tag": "error",

    // React 19 purity: flags render-body reads of Date.now(), Math.random(),
    // Date getters, and impure built-ins — the #1 source of hydration
    // mismatches ("Hydration failed because the server rendered HTML didn't
    // match the client"). This catches the bug class at lint time instead of
    // at runtime.
    "react-hooks/purity": "error",

    // TypeScript rules
    "@typescript-eslint/no-explicit-any": "off",
    "@typescript-eslint/no-unused-vars": "off",
    "@typescript-eslint/no-non-null-assertion": "off",
    "@typescript-eslint/ban-ts-comment": "off",
    "@typescript-eslint/prefer-as-const": "off",
    "@typescript-eslint/no-unused-disable-directive": "off",

    // React rules
    "react-hooks/exhaustive-deps": "off",
    "react/no-unescaped-entities": "off",
    "react/display-name": "off",
    "react/prop-types": "off",

    // Next.js rules
    "@next/next/no-img-element": "off",
    "@next/next/no-html-link-for-pages": "off",

    // General JavaScript rules
    "prefer-const": "off",
    "no-unused-vars": "off",
    "no-console": "off",
    "no-debugger": "off",
    "no-empty": "off",
    "no-irregular-whitespace": "off",
    "no-case-declarations": "off",
    "no-fallthrough": "off",
    "no-mixed-spaces-and-tabs": "off",
    "no-redeclare": "off",
    "no-undef": "off",
    "no-unreachable": "off",
    "no-useless-escape": "off",
  },
}, {
  ignores: [
    "node_modules/**",
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "workers/**/worker-configuration.d.ts",
    "examples/**",
    "skills/**",
    "scripts/**",
    ".zscripts/**",
    "mini-services/**",
    "tool-results/**",
    "tests/**",
    "playwright-report/**",
    "test-results/**",
    "_archive/**",
    "deployment/**",
    ".github/**",
    ".opencode/**",
    "تصميم تجريبي/**"
  ]
}];

export default eslintConfig;
