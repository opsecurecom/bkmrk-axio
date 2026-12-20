import ts from "typescript-eslint";
export default [
  { ignores: ["**/.next/**", "**/generated/**", "**/public/**"] },
  {
    files: ["**/*.{ts,tsx,js}"],
    languageOptions: { parser: ts.parser },
    rules: {
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-constant-binary-expression": "error",
      "no-fallthrough": "error",
    },
  },
];
