# twig-eslint-parser

An [ESLint](https://eslint.org) parser for [Twig](https://twig.symfony.com) templates. It turns a
`.twig` file into one AST that contains both the HTML markup and every Twig expression, with
every node pointing at its exact position in the template.

It is only a parser: it gives existing ESLint rules something to read and ships no rules of its
own. Its first use is linting Tailwind CSS classes in Drupal themes with
[`eslint-plugin-twig-tailwind`](https://github.com/alannapieralski/twig-lint/tree/main/packages/eslint-plugin-twig-tailwind), including classes that live inside Twig
expressions:

```twig
{% set classes = ['gap-fl-sm', 'grid-cols-1'] %}
<div{{ attributes.addClass(classes).addClass('md:grid-cols-2') }}>
  {% include 'numiko:card' with { classes: ['w-full'] } only %}
</div>
```

## How it works

1. A fork of [twig-lexer](https://gitlab.com/nightlycommit/twig-lexer) splits the Twig into tokens
   (see [Vendored code](#vendored-code)).
2. An HTML parser that began as a copy of
   [es-html-parser](https://github.com/yeonjuan/es-html-parser) reads the markup around it, into the
   tree [html-eslint](https://html-eslint.org) rules expect (see [Copied code](#copied-code)).
3. A port of Twig's own grammar reads each `{{ }}` and `{% %}` block into ESTree nodes (see
   [Ported code](#ported-code)).
4. Both trees go into one `Program`: the HTML in `body`, the Twig in `twigBody`.

The ESTree holds positions and structure, not meaning. Twig's `~` becomes `+`, for example, and
`|filter` becomes `.filter`. `twigOperator` holds the real operator where ESTree has none, and
`twigTest` a test's whole name (`same as`). `{% set %}` is a `var` declaration, `{% for %}` a
`ForOfStatement`, `{% import %}` and `{% from %}` declare their names, and `{% extends %}`, `{% use %}`, `{% include %}` and
`{% embed %}` are calls named after the tag.

So run rules that read strings and structure on `.twig` files, not general JavaScript rules. Many
ESLint core rules crash on Twig: turn them all off with `CORE_RULES_OFF` (see [Usage](#usage)).
There is no scope analysis, so `no-undef` and `no-unused-vars` report nothing.

## Installation

```sh
npm install --save-dev twig-eslint-parser eslint @eslint/js
```

Requires Node.js 20.19, 22.13 or 24 and later, and ESLint 8.57, 9 or 10, using flat config. The package is ESM only.

## Usage

```js
// eslint.config.js
import twigParser, { CORE_RULES_OFF } from 'twig-eslint-parser';

export default [
  {
    files: ['**/*.twig'],
    languageOptions: { parser: twigParser },
    rules: CORE_RULES_OFF,
  },
];
```

`CORE_RULES_OFF` turns off every ESLint core rule. A later config entry wins in ESLint, so put
this one after any config that turns core rules on for every file, such as
`js.configs.recommended`.

ESLint's `eslint-disable` and `eslint-enable` comments work inside Twig comments, which never reach the rendered page.
Every other Twig comment is left out of the comments ESLint reads, so its wording is never taken as configuration:

```twig
{# eslint-disable twig-html/indent #}
<div>
<p title="a"></p>
{# eslint-disable-next-line twig-html/quotes -- kept as the CMS writes it #}
<p title='b'></p>
<p title='c'></p> {# eslint-disable-line twig-html/quotes #}
</div>
```

Add rules that read HTML nodes, string literals or call expressions. For Tailwind CSS, use
[`eslint-plugin-twig-tailwind`](https://github.com/alannapieralski/twig-lint/tree/main/packages/eslint-plugin-twig-tailwind) instead of wiring this up by hand.

## Parser options

| Option | Default | Description |
|---|---|---|
| `ignoreInterpolatedAttributes` | `[]` | Attribute names (case-insensitive) to leave out of the HTML AST when their value contains Twig, such as `class="figure {{ classes }}"`. The recommended config of `eslint-plugin-twig-tailwind` sets `['class']`. |
| `rawContentTags` | `[]` | Extra element names (case-insensitive) whose content is read as raw text, added to `textarea` and `title`. |

`ignoreInterpolatedAttributes` exists because linters such as better-tailwindcss read HTML
attribute values as plain strings, so they would report `{{`, variable names and BEM fragments
such as `region--` as unknown classes. Every attribute left out is listed in the parser services, so nothing disappears
silently.

## Parser services

`readTwigServices(context.sourceCode, context.id)` reads `context.sourceCode.parserServices.twig`, and throws a clear error when another parser parsed the file. It describes what happened to the file:

| Property | Meaning |
|---|---|
| `convertedBlockCount` | Twig blocks turned into ESTree nodes. |
| `ignoredBlockCount` | Blocks with no expression worth parsing, such as `{% endif %}` or `{% trans %}`. |
| `diagnostics` | Every problem the parser read past instead of throwing on, in source order: each has a `code`, a `message` and a `range`. The codes are `DIAGNOSTIC_CODES`, and [`twig-html/no-parse-errors`](../eslint-plugin-twig-html/docs/rules/no-parse-errors.md) lists what each one means and when it stays quiet. |
| `unreadableTagStarts` | The start offset of every open tag the parser could not read cleanly: one with a stray quote, `<` or `=`, or no `>` before the end of the file. It is listed whether or not `diagnostics` reports the problem, so rules can leave such a tag alone. |
| `blocks` | Every Twig block (`print`, `tag` or `comment`) with its range, which ends at the closing delimiter and leaves out the line break Twig removes after a tag, its tag name and `depthChange`: `1` for a tag that opens a nested block such as `{% if %}`, `-1` for one that closes it, `0` otherwise, including the short forms `{% set x = 1 %}`, `{% block title page_title %}` and Drupal's `{% trans 'Hello' %}`, which have no body. `bracketPairs` lists the offsets of each `{`, `[` or `(` and its closing bracket, read from the lexer, so strings and `#{ }` are never mistaken for brackets. `inlineComments` lists the range of each `# comment` inside the block. The `twig-html` rules use it, for example to keep attributes wrapped in a Twig block together and to indent the lines inside brackets. |
| `omittedAttributes` | Attributes left out by `ignoreInterpolatedAttributes`, with their name, range, the `Attribute` node itself and its `owner`, the `Tag`, `ScriptTag` or `StyleTag` node it was taken from. `twig-tailwind/no-twig-interpolation` reports them, and every `twig-html` rule puts them back in their place among the owner's attributes. |
| `strings` | Every Twig string literal, read from the lexer, with its range (quotes included), its `quote` (`'` or `"`) and whether it interpolates `#{ }`. It covers tags that never become ESTree nodes, such as `{% trans %}`, and blocks that fail to convert. `twig-html/quotes` uses it. |

The parser throws only when it cannot build a tree with correct ranges: Twig it cannot tokenise, such as
an unclosed `{{`, and Twig tags that do not pair up. ESLint then shows one parsing error and no rule
runs. Every other problem is listed in `diagnostics` and the tree is built as usual.

## Markup

Where a Twig block sits decides what it becomes:

- **Touching the end of a tag name**, it is part of the open tag start (`openStart`), not an
  attribute: `<div{{ attributes }}>` is named `div`, and `<h{{ level }}>` is named `h`. With
  whitespace before it, as in `<div {{ attributes }}>`, it is an attribute.
- **Straight after `<`**, a print is the tag name, kept as written (`<{{ html_element }}>`).
- **Among the attributes**, a Twig tag is an attribute of its own, so
  `<span {% if x %}class="a"{% endif %}>` has three. A print touching an attribute name continues the
  name (`data-{{ name }}="x"`). Comments between attributes are left out.

The tree differs from a browser's in these cases:

- A closing tag that matches an element further up closes the elements in between, so one element
  that is never closed does not take in the rest of the document. A browser ignores a tag such as
  `</span>` when a block element such as `div` is open in between.
- When no open element has a closing tag's name, and the closing tag or the innermost open element is
  named by Twig alone, the two are paired: `<{{ tag }}>x</div>` is one element.
- `/>` closes any element, not only void ones.
- Drupal's `<head-placeholder>`, `<css-placeholder>`, `<js-placeholder>` and
  `<js-bottom-placeholder>` are void elements in every project. The list is `DRUPAL_VOID_ELEMENTS` in
  `src/drupal.ts`.

## Strings

Every Twig string becomes a `TemplateLiteral` whose range covers the Twig quotes, because Twig
strings behave like JavaScript template literals: they may span lines, and double-quoted ones
interpolate with `#{ }`, which becomes an expression. Two cases stay a plain `Literal`: hash keys
such as `'class'` in `{'class': ...}`, which cannot be template literals, and strings containing a
backtick or `${`, which a template literal would read differently.

`findTwigStrings(code)` returns the range and quote of every Twig string, and whether it contains
`#{ }`, using only the lexer. `eslint-plugin-twig-tailwind`'s processor uses it.

## Helpers for rules

Rules import these instead of keeping their own copies.

| Export | Use |
|---|---|
| `ELEMENT_NODE_TYPES` | The node types that are elements: `Tag`, `ScriptTag` and `StyleTag`. |
| `RAW_TEXT_ELEMENT_NAMES` | The element name of each raw-text node type (`ScriptTag` is `script`, `StyleTag` is `style`). |
| `SINGLE_TOKEN_NODE_TYPES` | The node types that are one token, `Comment` and `Doctype`. |
| `isOpeningTag(block)`, `isClosingTag(block)`, `isMiddleTag(block)` | Tell what a Twig block does to nesting: `{% if %}`, `{% endif %}`, `{% else %}`, `{% elseif %}` or `{% plural %}`. |
| `depthChangeWithin(range, blocks)`, `isTwigBalancedWithin(range, blocks)` | Measure the Twig nesting inside a range. |
| `isRangeWithin(inner, outer)` | Tell whether one range lies inside another, ends included. |
| `isAttributeNode(value)`, `isNamedAttribute(attribute)`, `containsTwig(attribute)` | Tell an attribute node from the other nodes in an open tag, whether it has a name, and whether its name or value holds Twig. |

## Known limitations

- **Twig tags that do not pair up** are a parsing error, reported at the first tag that is wrong. Block
  tags are told from one-line tags by name, and any tag the parser does not know counts as a block tag
  when an `end` tag of its name appears in the file.
- **Concatenated strings** (`'c-grid--' ~ count ~ '-items'`) stay separate strings joined by `+`,
  so rules see each fixed fragment on its own.
- **Elements opened or closed in different Twig branches**, such as
  `{% if url %}<a href="{{ url }}">{% else %}<span>{% endif %}`, cannot be paired: the markup is read
  as one document, so the element appears unclosed. Rules can tell such elements apart with the
  `blocks` service, whose `depthChange` shows where each Twig block opens and closes. The problems
  it hides are listed under Known gaps on the
  [`no-parse-errors`](../eslint-plugin-twig-html/docs/rules/no-parse-errors.md) page.
- **Twig printed straight after Twig among attributes** is read as one attribute: in
  `<div {{ attributes }}{{ title_attributes }}>` and `<div {{ attributes }}class="a">` the parser cannot
  tell two attribute lists from one attribute name built from Twig, such as `{{ prefix }}{{ name }}="a"`.
  A space between them keeps them apart.
- **A Twig tag touching an unquoted value** is read as part of the value: in
  `<input type=checkbox{% if c %} checked{% endif %}>` the value of `type` is `checkbox{% if c %}`.
  Quoting the value keeps them apart.
- **A `<` straight before a print** opens a tag, in text too: `a <{{ b }}` is read as an element, because the
  parser cannot tell it from `<{{ tag }}>`. A space after the `<` keeps it as text.
- **Very deep nesting** fails: ESLint overflows the call stack at roughly 4,000 nested elements, and the
  parser reports "nested too deeply" above roughly 7,000. Both vary with the Node version.
- **Some tags never reach `twigBody`**: `apply`, `autoescape`, a `block` with a body, `deprecated`,
  `flush`, `guard`, `sandbox`, `trans`, `types`, `verbatim` and custom tags. `only`,
  `ignore missing` and the names after `use ... with` are read and not kept.
- **Oxlint** cannot use this parser: it does not support custom HTML parsers yet.

## Supported Twig

Twig 3 syntax up to 3.30, whatever version a project uses:

- **Twig newer than 3.30:** a block using its new syntax is reported as `x-unparsed-twig`.
- **Older Twig 3:** syntax the project's own version lacks is not reported, such as `===` on Twig 3.19.
  A few blocks that older releases parse are reported because 3.30 is stricter, such as `a is same as`
  with no argument. Twig fails to render them anyway.
- **Blocks Twig refuses:** not all are reported. One with a clear tree is read, such as
  `{% set true = 1 %}`.

Tests compare the parser with real Twig 3.30, and with parse5, which reads HTML as a browser does.
They do not compare source ranges with Twig's, cannot tell `a|b` from `a.b`, and do not compare a named
argument given twice faithfully.

## Upgrading Twig

Run these from `packages/twig-eslint-parser`.

1. Set the new version in `tools/twig-oracle/composer.json` and run `composer update` there.
   Dependabot opens a pull request with this step done when Twig releases.
2. `npm run syntax:twig` rewrites `twig-syntax.json`. Its diff is the list of new syntax.
3. `npm run golden:twig` rewrites the fixtures' golden token and block verdict files. It stops with
   the class name when Twig has a node `tools/twig-oracle/describe-tree.php` cannot describe yet.
4. `npm test`. Each failure names what to change:
   - **Syntax coverage:** add the new syntax to a fixture in `test/fixtures/twig`, then rerun
     step 3.
   - **Lexer parity:** the lexer tokenises something differently from Twig. Add a patch to
     `third_party/twig-lexer` (see its `UPSTREAM.md`).
   - **Block verdicts:** the parser cannot read a block Twig accepts, or groups it differently.
   - **Operators, tests and tags:** operators with their precedence live in
     `src/twig/operators.ts`, the grammar of each converted tag in `src/twig/tag-grammar.ts`, and
     tests that take one argument without brackets and the tags deliberately left unconverted in
     `src/twig/syntax.ts`.
5. Run `npm run corpus` on real templates before releasing.

## Ported code

The grammar in `src/twig` is a TypeScript port of the Twig 3.30 parser, which is PHP and keeps no source
offsets. Twig is licensed under the BSD 3-Clause License, kept in
[`third_party/twig/LICENSE`](third_party/twig/LICENSE) and named in [NOTICE](NOTICE).

| Our file | Twig 3.30 source (`src/` in [twigphp/Twig](https://github.com/twigphp/Twig/tree/v3.30.0)) |
|---|---|
| `src/twig/expression-grammar.ts` | `ExpressionParser/Infix/*`, `ExpressionParser/Prefix/*` apart from literals, `ExpressionParser/Infix/ArgumentsTrait.php` |
| `src/twig/literal-grammar.ts` | `ExpressionParser/Prefix/LiteralExpressionParser.php` (strings, sequences and mappings) |
| `src/twig/operators.ts` | operator precedences in `ExpressionParsers.php` and `Extension/CoreExtension.php` |
| `src/twig/tag-grammar.ts` | `TokenParser/{If,Do,With,Set,For,Macro,Block,Include,Embed,Extends,Use,Import,From}TokenParser.php` |
| `src/twig/token-stream.ts` | `TokenStream.php` and `Token.php` (`expect`, its message and the token names) |
| `src/twig/tag-structure.ts` | `Parser.php` (`subparse` and the tag stack) |

## Vendored code

`src/lexer` is twig-lexer 1.0.0, a TypeScript port of Twig's lexer that has not been released since April
2024, brought up to Twig 3.30. Never edit it by hand: it is generated from the upstream files in
`third_party/twig-lexer/pristine` plus the patches in `third_party/twig-lexer/patches`, and
`npm run vendor:check` fails when it differs. [`UPSTREAM.md`](third_party/twig-lexer/UPSTREAM.md) lists
each patch.

## Copied code

`src/html-parser` started as a copy of [es-html-parser](https://github.com/yeonjuan/es-html-parser)
0.3.2, and is edited in place. [`UPSTREAM.md`](third_party/es-html-parser/UPSTREAM.md) lists where it
reads markup differently and why. Fixes made in es-html-parser since then have to be copied by hand. Keep the
node types and property names, because html-eslint rules and better-tailwindcss read them.
es-html-parser is licensed under the MIT License, kept
in [`third_party/es-html-parser/LICENSE.md`](third_party/es-html-parser/LICENSE.md) and named in
[NOTICE](NOTICE).

## Development

Run these from the repository root; see the [root README](https://github.com/alannapieralski/twig-lint#readme) for the rest.

| Command | What it does |
|---|---|
| `npm test -w twig-eslint-parser` | Unit, parity and ESLint tests. |
| `npm run typecheck -w twig-eslint-parser` | Type-checks the lexer with its upstream's settings and everything else (strict). |
| `npm run build -w twig-eslint-parser` | Compiles to `dist`. |
| `npm run test:upstream -w twig-eslint-parser` | Runs twig-lexer's own test suite against the patched code. |
| `npm run vendor:check -w twig-eslint-parser` / `vendor:write` | Checks or regenerates `src/lexer` from pristine plus patches. |
| `npm run golden:twig -w twig-eslint-parser` | Regenerates the fixture golden files with real Twig (needs PHP and `composer install` in `tools/twig-oracle`). |
| `npm run syntax:twig -w twig-eslint-parser` | Regenerates `twig-syntax.json` from the installed Twig (same requirements). |
| `npm run corpus -w twig-eslint-parser` | Checks the lexer against real Twig, and the parser's output node by node, on every template in your corpus (the lexer and HTML oracle checks need PHP). See the root README. |

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). The lexer is derived from
twig-lexer by Eric MORAND, also Apache-2.0. The markup reader is derived from es-html-parser by
YeonJuan, and the HTML visitor keys from html-eslint, both MIT. The Twig grammar is a port of the
Twig parser, BSD 3-Clause (see [Ported code](#ported-code)).
