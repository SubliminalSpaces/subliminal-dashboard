import js from "@eslint/js";

export default [
  { ignores: [".npm-cache/**", "dist/**", "public/**"] },
  js.configs.recommended,
];
