// @ts-check
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // ── Global ignores ────────────────────────────────────────────────────────
  {
    ignores: [
      "dist/**",
      "coverage/**",
      "node_modules/**",
      "eslint.config.js",
      "tsup.config.ts",
      "vitest.config.ts",
    ],
  },

  // ── Base JS recommended ────────────────────────────────────────────────────
  eslint.configs.recommended,

  // ── TypeScript strict + stylistic (source only) ────────────────────────────
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,

  // ── Shared type-aware parser config ───────────────────────────────────────
  {
    languageOptions: {
      parserOptions: {
        project: "./tsconfig.eslint.json",
        // tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // ── Source files ──────────────────────────────────────────────────────────
  {
    files: ["src/**/*.ts"],
    rules: {
      // ── Error prevention ────────────────────────────────────────────────
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/require-await": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/strict-boolean-expressions": [
        "error",
        {
          allowString: false,
          allowNumber: false,
          allowNullableObject: true,
          allowNullableBoolean: false,
          allowNullableString: false,
          allowNullableNumber: false,
          allowAny: false,
        },
      ],

      // ── Code style ──────────────────────────────────────────────────────
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/explicit-function-return-type": [
        "error",
        { allowExpressions: true, allowTypedFunctionExpressions: true },
      ],
      "@typescript-eslint/no-inferrable-types": "error",
      "@typescript-eslint/prefer-readonly": "error",
      "@typescript-eslint/prefer-nullish-coalescing": "error",
      "@typescript-eslint/prefer-optional-chain": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "no-console": "warn",
      "eqeqeq": ["error", "always"],
      "no-throw-literal": "off",
      "@typescript-eslint/no-throw-literal": "off",
      "@typescript-eslint/only-throw-error": "error",

      // ── Relax overly strict rules for this codebase ──────────────────────
      // We use `as const` enums, not TS enums
      "@typescript-eslint/prefer-enum-initializers": "off",
      // Private fields in constructor params are fine
      "@typescript-eslint/parameter-properties": "off",
      // Record<string, unknown> is the correct escape hatch for wire types
      "@typescript-eslint/no-redundant-type-constituents": "off",
    },
  },

  // ── Test files — relax strict rules that don't apply to test helpers ────────
  {
    files: ["tests/**/*.ts"],
    rules: {
      // Type-safety relaxations — test helpers use flexible typing by design
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-unsafe-type-assertion": "off",
      // Test assertions routinely use ! and as casts on known-good values
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unnecessary-type-assertion": "off",
      // Test control flow is intentionally loose
      "@typescript-eslint/explicit-function-return-type": "off",
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/no-floating-promises": "off",
      "@typescript-eslint/strict-boolean-expressions": "off",
      "@typescript-eslint/no-unnecessary-condition": "off",
      // Test helpers do use catch (err) without typing
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "off",
      // Array literal style is fine in tests
      "@typescript-eslint/array-type": "off",
      // Void expressions OK in test callbacks
      "@typescript-eslint/no-confusing-void-expression": "off",
      // Template literals with non-string types fine in test output
      "@typescript-eslint/no-base-to-string": "off",
      // console.log fine in tests
      "no-console": "off",
    },
  }
);
