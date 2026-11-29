import type { PluginConfig as SortImportsOptions } from "@ianvs/prettier-plugin-sort-imports";
import type { Config } from "prettier";
import type { PluginOptions } from "prettier-plugin-tailwindcss";

export default {
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindStylesheet: "./src/styles.css",
  tailwindFunctions: ["cn", "cva"],
  overrides: [
    {
      files: ["src/**/*.{ts,tsx}", "tests/**/*.ts"],
      options: {
        plugins: [
          "@ianvs/prettier-plugin-sort-imports",
          // Must stay last.
          "prettier-plugin-tailwindcss",
        ],
        importOrder: [
          "<BUILTIN_MODULES>",
          "",
          "<THIRD_PARTY_MODULES>",
          "",
          "^[./]",
        ],
        importOrderTypeScriptVersion: "5.0.0",
      } satisfies SortImportsOptions,
    },
  ],
} satisfies Config & PluginOptions;
