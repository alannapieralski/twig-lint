# eslint-plugin-twig-html

ESLint rules for the HTML layout and quoting in Twig templates. The rules read the markup through
[`twig-eslint-parser`](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser)
and understand Twig blocks, so their fixes keep Twig nesting and Twig inside tags intact.

```twig
<button
  type="button"
  class="flex items-center"
  aria-controls="accordion-{{ id }}"
>
```

## Installation

```sh
npm install --save-dev eslint-plugin-twig-html eslint
```

Requires Node.js 20.19, 22.13 or 24 and later, and ESLint 8.57 or later, using flat config. The package is ESM only. `twig-eslint-parser` is
installed with it.

## Usage

```js
// eslint.config.js
import twigHtml from 'eslint-plugin-twig-html';

export default [twigHtml.configs.recommended];
```

`configs.recommended` applies to `**/*.twig` except `**/*.svg.twig`, sets `twig-eslint-parser` as the parser and turns on
`twig-html/attrs-newline`, `twig-html/indent`, `twig-html/multiline-html-element-content-newline`, `twig-html/no-parse-errors` and `twig-html/quotes` as warnings. It works next to `eslint-plugin-twig-tailwind`'s recommended
config, which uses the same parser. That config leaves `class` attributes containing Twig out of the tree; every `twig-html` rule
still counts them, checks their quotes and leaves their values alone.

It also turns off every ESLint core rule for these files, so put it after any config that turns them on (see [`CORE_RULES_OFF`](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser#usage)).

Rules can be switched off from a template with [ESLint directives in Twig comments](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser#usage).

## Rules

| Rule | Description | Recommended | Fixable |
|---|---|---|---|
| [`attrs-newline`](docs/rules/attrs-newline.md) | Put each attribute of a tag with many attributes on its own line | warn | yes |
| [`indent`](docs/rules/indent.md) | Indent HTML and Twig blocks one step per level of nesting | warn | yes |
| [`multiline-html-element-content-newline`](docs/rules/multiline-html-element-content-newline.md) | Require a line break before and after the content of a multi-line element | warn | yes |
| [`no-parse-errors`](docs/rules/no-parse-errors.md) | Report markup and Twig the parser read past but that a browser or Twig would treat as an error | warn | no |
| [`quotes`](docs/rules/quotes.md) | Use double quotes around HTML attribute values and single quotes around Twig strings, each configurable | warn | yes |


## Known limitations

Gaps in a single rule are listed on its page. These cut across rules:

- **Elements opened or closed in different Twig branches** are never fixed across a branch, by any rule.
- **Open tags the parser could not read cleanly**, such as one missing its `>` at the end of the file or
  with an unquoted value that runs into the next tag (`<li id=b<span>`), are never fixed. See
  [`no-parse-errors`](docs/rules/no-parse-errors.md).
- Other limits come from the parser: see
  [its known limitations](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser#known-limitations).

## Licence

Apache License 2.0. See [LICENSE](LICENSE).
