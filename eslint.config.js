import js from "@eslint/js";

const jsxReferences = {
  create({ sourceCode }) {
    return {
      JSXOpeningElement(node) {
        let name = node.name;
        while (name.type === "JSXMemberExpression") name = name.object;
        if (
          name.type === "JSXIdentifier" &&
          (node.name !== name || /^[A-Z]/.test(name.name))
        ) {
          sourceCode.markVariableAsUsed(name.name, name);
        }
      },
    };
  },
};

export default [
  { ignores: [".npm-cache/**", "dist/**", "public/**"] },
  js.configs.recommended,
  {
    files: ["src/**/*.jsx"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { atlas: { rules: { "jsx-references": jsxReferences } } },
    rules: { "atlas/jsx-references": "error" },
  },
];
