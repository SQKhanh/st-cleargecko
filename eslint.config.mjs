import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [".next/**", "out/**", "build/**", "next-env.d.ts", "node_modules/**"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
  // Slice-gated Harness: enforce <= 300 LOC on completed layers, widening to ALL src/**/*.{ts,tsx} in Slice 4.
  {
    files: [
      "src/domain/**/*.{ts,tsx}",
      "src/adapters/**/*.{ts,tsx}",
      "src/infra/**/*.{ts,tsx}",
      "src/services/**/*.{ts,tsx}",
      "src/app/api/**/*.{ts,tsx}",
    ],
    rules: {
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
    },
  },
];

export default eslintConfig;
