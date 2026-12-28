import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'dist/**', 'avaliacao/.cache/**'] },
  js.configs.recommended,
  {
    files: ['motor/**/*.js', 'avaliacao/**/*.js', 'testes/**/*.js', 'fluxos/**/*.mjs', 'ferramentas/**/*.mjs', 'site/montar.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
  },
  {
    files: ['site/**/*.js'],
    ignores: ['site/montar.mjs'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
  },
];
