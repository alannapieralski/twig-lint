import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import { defineConfig } from 'eslint/config';
import importX from 'eslint-plugin-import-x';
import tseslint from 'typescript-eslint';

const FIXED_VALUES = [
  'Literal',
  'UnaryExpression[argument.type="Literal"]',
  'TemplateLiteral[expressions.length=0]',
  'ArrayExpression[elements.length>0]',
  'NewExpression[callee.name=/^(Set|Map)$/][arguments.0.type="ArrayExpression"]',
  'NewExpression[callee.name="RegExp"]',
];

const MODULE_LEVEL_CONSTANT_VALUES = [
  ...FIXED_VALUES,
  ...FIXED_VALUES.map((value) => `TSAsExpression > ${value}`),
  ...FIXED_VALUES.map((value) => `TSSatisfiesExpression > ${value}`),
];

const EXPAND_WHEN_NOT_EMPTY = {
  minProperties: 1,
  multiline: true,
  consistent: true 
};

const EXPAND_WHEN_MULTILINE = {
  multiline: true,
  consistent: true 
};

const MULTILINE_STATEMENTS = ['multiline-const', 'multiline-let', 'multiline-expression'];

export default defineConfig([
  {
    ignores: [
      '.claude/**',
      '**/dist/**',
      '**/third_party/**',
      'packages/twig-eslint-parser/src/es-html-parser/**',
      'packages/twig-eslint-parser/src/lexer/**',
    ],
  },
  {
    files: ['**/*.{js,ts}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: {
      '@stylistic': stylistic,
      'import-x': importX 
    },
    rules: {
      '@stylistic/indent': ['warn', 2],
      '@stylistic/quotes': ['warn', 'single', {
        avoidEscape: true 
      }],
      '@stylistic/semi': ['warn', 'always'],
      '@stylistic/keyword-spacing': 'warn',
      '@stylistic/max-len': ['warn', {
        code: 120,
        ignoreStrings: true,
        ignoreTemplateLiterals: true,
        ignoreRegExpLiterals: true 
      }],
      '@stylistic/max-statements-per-line': ['warn', {
        max: 1 
      }],
      '@stylistic/newline-per-chained-call': ['warn', {
        ignoreChainWithDepth: 2 
      }],
      '@stylistic/object-curly-newline': ['warn', {
        ObjectExpression: EXPAND_WHEN_NOT_EMPTY,
        ObjectPattern: EXPAND_WHEN_MULTILINE,
        TSTypeLiteral: EXPAND_WHEN_NOT_EMPTY,
        ImportDeclaration: EXPAND_WHEN_MULTILINE,
        ExportDeclaration: EXPAND_WHEN_NOT_EMPTY,
      }],
      '@stylistic/object-property-newline': 'warn',
      '@stylistic/padding-line-between-statements': [
        'warn',
        {
          blankLine: 'always',
          prev: ['const', 'let'],
          next: 'expression' 
        },
        {
          blankLine: 'always',
          prev: 'expression',
          next: ['const', 'let'] 
        },
        {
          blankLine: 'always',
          prev: MULTILINE_STATEMENTS,
          next: '*' 
        },
        {
          blankLine: 'always',
          prev: '*',
          next: MULTILINE_STATEMENTS 
        },
        {
          blankLine: 'always',
          prev: 'block-like',
          next: '*' 
        },
        {
          blankLine: 'always',
          prev: '*',
          next: ['block-like', 'if', 'for', 'try', 'return', 'export'] 
        },
      ],
      '@stylistic/brace-style': ['warn', '1tbs', {
        allowSingleLine: false 
      }],
      'curly': ['warn', 'all'],
      '@typescript-eslint/consistent-type-imports': ['warn', {
        prefer: 'type-imports',
        fixStyle: 'separate-type-imports' 
      }],
      '@typescript-eslint/no-import-type-side-effects': 'warn',
      '@typescript-eslint/no-shadow': 'warn',
      'import-x/consistent-type-specifier-style': ['warn', 'prefer-top-level'],
      'import-x/no-duplicates': 'warn',
      'import-x/order': ['warn', {
        'groups': ['builtin', 'external', 'internal', 'parent', 'sibling', 'index', 'type'],
        'newlines-between': 'never',
      }],
      'no-console': ['warn', {
        allow: ['warn', 'error'] 
      }],
      'no-shadow': 'off',
      'no-restricted-syntax': ['warn', ...MODULE_LEVEL_CONSTANT_VALUES.map((value) => ({
        selector: `:matches(Program, ExportNamedDeclaration) > VariableDeclaration[kind='const'] > VariableDeclarator[id.name=/^[a-z]/] > ${value}`,
        message: 'A module-level constant is SCREAMING_SNAKE_CASE.',
      }))],
    },
  },
  {
    files: ['tools/**/*.ts', 'packages/*/scripts/**/*.ts'],
    rules: {
      'no-console': 'off' 
    },
  },
]);
