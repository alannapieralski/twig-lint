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

1. **Twig** is tokenised by a fork of [twig-lexer](https://gitlab.com/nightlycommit/twig-lexer)
   brought up to Twig 3.30 (see [the vendored code](#vendored-code)).
2. **Markup** is read by an HTML parser that began as a copy of
   [es-html-parser](https://github.com/yeonjuan/es-html-parser), the parser behind
   [html-eslint](https://html-eslint.org) (see [Copied code](#copied-code)), so the tree has the shape
   html-eslint rules and better-tailwindcss expect. The lexer's Twig blocks are handed to it as template
   ranges, and the markup reader treats each one according to where it sits (see
   [Markup](#markup)).
3. Every `{{ }}` and `{% %}` block is read by **a grammar that follows Twig's own parser**: the
   same operators, precedence and associativity, and the same tag syntax. It builds ESTree nodes as
   it reads (`set` becomes a `var` declaration, `~` becomes `+`, `|filter` becomes `.filter`, `and`
   becomes `&&`, and so on). Every node keeps the source range it has in the template, so rule
   reports and autofixes land on the right characters. Where ESTree has no operator for Twig's,
   `operator` holds the nearest one and `twigOperator` the real one (`~`, `in`, `starts with`,
   `is not`), and a test keeps its whole name in `twigTest` (`same as`). `{% for %}` is a
   `ForOfStatement`, `{% import %}` and `{% from %}` declare their names, and `{% extends %}`,
   `{% use %}`, `{% include %}` and `{% embed %}` are calls named after the tag.

   The parser reads every block Twig accepts. It does not promise to reject every block Twig
   rejects: a block it cannot build a tree for is reported as `x-unparsed-twig`, and one with a
   clear tree is read, such as `{% set true = 1 %}`, which only Twig itself refuses.
4. Both trees are combined into one `Program`: the HTML in `body`, the Twig expressions in
   `twigBody`.

The ESTree is only a vehicle for positions and structure. It does not mean what the Twig means
(`a ~ b` looks like `a + b`), so run rules that read strings and structure on `.twig` files, not
general JavaScript rules. Many ESLint core rules crash on Twig, so turn them all off with
`CORE_RULES_OFF` (see [Usage](#usage)). There is also no scope analysis, so `no-undef` and
`no-unused-vars` report nothing.

## Installation

```sh
npm install --save-dev twig-eslint-parser eslint @eslint/js
```

Requires Node.js 20.19, 22.13 or 24 and later, and ESLint 8.57 or later, using flat config. The package is ESM only.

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
| `unreadableTagStarts` | The start offset of every open tag the parser could not read cleanly: one with a stray quote or `<`, or no `>` before the end of the file. It is listed whether or not `diagnostics` reports the problem, so rules can leave such a tag alone. |
| `blocks` | Every Twig block (`print`, `tag` or `comment`) with its range, which ends at the closing delimiter and leaves out the line break Twig removes after a tag, its tag name and `depthChange`: `1` for a tag that opens a nested block such as `{% if %}`, `-1` for one that closes it, `0` otherwise, including the short forms `{% set x = 1 %}`, `{% block title page_title %}` and Drupal's `{% trans 'Hello' %}`, which have no body. `bracketPairs` lists the offsets of each `{`, `[` or `(` and its closing bracket, read from the lexer, so strings and `#{ }` are never mistaken for brackets. `inlineComments` lists the range of each `# comment` inside the block. The `twig-html` rules use it, for example to keep attributes wrapped in a Twig block together and to indent the lines inside brackets. |
| `omittedAttributes` | Attributes left out by `ignoreInterpolatedAttributes`, with their name, range, the `Attribute` node itself and its `owner`, the `Tag`, `ScriptTag` or `StyleTag` node it was taken from. `twig-tailwind/no-twig-interpolation` reports them, and every `twig-html` rule puts them back in their place among the owner's attributes. |
| `strings` | Every Twig string literal, read from the lexer, with its range (quotes included), its `quote` (`'` or `"`) and whether it interpolates `#{ }`. It covers tags that never become ESTree nodes, such as `{% trans %}`, and blocks that fail to convert. `twig-html/quotes` uses it. |

A problem is thrown only when the parser cannot build a tree with correct ranges: invalid Twig, such as an
unclosed `{{`, and Twig tags that do not pair up. ESLint reports it as a parsing error with its position, and
no rule runs. Broken markup is read on as a browser reads it, so a tag whose `>` is missing before the next
tag takes that tag in as attributes and is noted. Every other problem, such as
a stray closing tag, an element that is never closed or a block that is not valid Twig, is listed in `diagnostics`
and the tree is built as usual. An unquoted attribute value that runs into the next tag (`<li id=b<span>`) is read
as one attribute value and noted the same way. Unknown Twig tags, filters and functions are not checked: they
depend on the extensions a site loads.

## Markup

The markup reader knows where every Twig block is, and what kind it is, so a block means what its
position in the markup says:

- Twig touching the end of a tag name is part of the open tag start (`openStart`), not an
  attribute, whatever kind of block it is and whatever it outputs, and the name ends where it
  starts: `<div{{ attributes }}>` is named `div`, and `<h{{ level }}>` and
  `<h{% if big %}1{% else %}2{% endif %}>` are named `h`. Only whitespace, `/` or `>` ends the open
  tag start. Close tags end their name the same way, so `</h{{ level }}>` closes `<h{{ level }}>`
  and `<input{{ attr }}>` stays a void `input`. Twig with whitespace before it, as in
  `<div {{ attributes }}>`, is an attribute. When no open element has a closing tag's name, and the
  closing tag or the innermost open element is named by Twig alone, the two are paired, so
  `<{{ tag }}>x</div>` and `<div>x</{{ tag }}>` are each one element. A print straight after `<` (`<{{ html_element }}>`) is
  the tag name, kept as written; otherwise `<` opens a tag only before an ASCII letter, so `x <3` is
  text.
- A Twig tag ends an attribute name and becomes an attribute of its own
  (`<span {% if x %}class="a"{% endif %}>` has the attributes `{% if x %}`, `class` and
  `{% endif %}`); comments between attributes are skipped. A print touching an attribute name
  continues it (`data-{{ name }}="x"`).
- A close tag's name ends at whitespace, `/` or `>`, as in a browser: `</div class="x">` closes a
  `div`, and `</ div>` closes nothing. Names pair ignoring whitespace inside Twig, so
  `</{{element}}>` closes `<{{ element }}>`; Twig names keep their case. A close tag that matches an element further up closes the elements in between,
  so one element that is never closed stays open on its own instead of taking in the rest of the
  document. Unlike a browser, the parser does this for a tag such as `</span>` even when a block
  element such as `div` is open in between.
- Drupal: `<head-placeholder>`, `<css-placeholder>`, `<js-placeholder>` and
  `<js-bottom-placeholder>` are always void elements, whatever the project, because Drupal swaps the exact opening tag and the
  templates leave them unclosed. The list is `DRUPAL_VOID_ELEMENTS` in `src/drupal.ts`, next to the
  rest of the parser's Drupal knowledge; everything else in this section is plain Twig and HTML.
- `textarea` and `title` content is raw text, as in HTML, and Twig inside `script`, `style` and raw
  text never ends the element early. Raw text ends where a browser ends it, at `</` and the
  element's name followed by whitespace, `/` or `>`, so `x = "</";` stays inside a script.
- A comment ends at `-->` or `--!>`, with any extra dashes before them in its text, and `<!-->` and
  `<!--->` are empty comments, as in a browser.
- Twig delimiters inside `{% verbatim %}` are printed as text, so they are hidden from the markup
  reader.

Every node's range, location and text are the original template's.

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
| `isAttributeNode(value)`, `containsTwig(attribute)` | Tell an attribute node from the other nodes in an open tag, and whether its name or value holds Twig. |

## Known limitations

- **Twig tags that do not pair up** are a parsing error ("Twig tags don't pair up: ..."), reported at
  the first tag that is wrong. A closing tag must be `end` plus the name of the tag it closes, so an
  `{% endif %}` with no `{% if %}`, a bare `{% end %}`, an `{% endfor %}` closing an `{% if %}` and an
  `{% if %}` that is never closed all fail. Twig rejects these templates when it renders them. Block tags
  are told from one-line tags by name (`if`, `for`, `trans`, `cache` and so on), and any other tag
  counts as a block tag when an `end` tag of its name appears in the file.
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
- **Very deep nesting.** ESLint itself overflows the call stack at roughly 4,000 nested elements (for example
  thousands of `<li>` without their close tags), and the run fails with "Maximum call stack size exceeded". Above
  roughly 7,000 levels the parser stops first with a "nested too deeply" error, which ESLint reports as a
  parsing error for the file. The thresholds vary with the Node version.
- **Some tags never reach `twigBody`**: `apply`, `autoescape`, a `block` with a body, `deprecated`,
  `flush`, `guard`, `sandbox`, `trans`, `types`, `verbatim` and custom tags. `only`,
  `ignore missing` and the names after `use ... with` are read and not kept.
- **Oxlint** cannot use this parser: it does not support custom HTML parsers yet.

## Supported Twig

Twig 3.x syntax up to 3.30, verified against real Twig 3.30. The grammar reads the newest Twig 3
syntax, which accepts nearly everything older Twig 3 releases accept. A template is not reported for
syntax its own Twig lacks, such as `===` on Twig 3.19. A few blocks that older releases parse are
reported because 3.30 is stricter, such as a test with no argument where it needs one
(`a is same as`) or an arrow function with a unary operator before it (`-(a) => b`); Twig fails to
render both anyway. A block using syntax newer than 3.30 is reported as `x-unparsed-twig`.

How this is checked:

- `test/fixtures/twig/twig-syntax.json` lists every tag, test, operator, expression form, token
  type and punctuation character Twig 3.30 defines, read from Twig's own registries by
  `tools/twig-oracle/syntax.php`. `test/syntax-coverage.test.ts` fails if the fixture templates
  do not use every one of them, or a hand-kept list of forms the registries do not name (string
  and number forms, hash keys, named arguments, whitespace control, comments, and Twig inside
  markup), or if the parser cannot convert every operator and test.
- Every fixture matches Twig 3.30.0's own tokens exactly, and its output passes the node-by-node
  checks in `test/support/output-checks.ts`: ranges, locations and text match the source, every
  string appears once, every tag and attribute is read, and every element closes.
- The parser reads every fixture block Twig accepts. `tools/twig-oracle/parse.php` records Twig's
  verdict on every block in `<name>.blocks.json`, and `test/parser/twig-block-verdicts.test.ts`
  fails on a block Twig accepts and the parser does not. The corpus check `parser/block-verdicts`
  does the same on real templates.
- The parser reads each accepted block as Twig does: the same operators grouped the same way, with the
  same names, values and arguments. The same three files hold and compare the trees, which
  `tools/twig-oracle/describe-tree.php` and `test/support/describe-tree.ts` write as text, so
  `a - b - c` reads `((a - b) - c)`. This covers `{{ }}`, `if`, `elseif`, `for`, `set`, `do`,
  `with`, `include`, `embed` and the short form of `block`. It does not compare source ranges, and
  it cannot tell `a|b` from `a.b`, which have the same shape in our tree. Numbers PHP writes with
  an exponent (`0.00001`), a loop key the template itself names `_key` and a named argument given
  twice are also not compared faithfully.
- The markup in `test/fixtures/html` is es-html-parser's own examples, some with Twig in place of
  its template syntax. `test/parser/markup-tree.test.ts` compares each tree with the one
  es-html-parser records, kept as text in `<name>.tree.txt`. The tree of
  `custom-tag-raw-content.html` is ours, recorded with our `rawContentTags` option, not
  es-html-parser's. It also compares the other examples and 2,000 random nested templates with
  parse5, which reads HTML as a browser does. That comparison covers tags, attributes and nesting.
- On real templates (Drupal core, contributed modules and themes) the lexer matches
  Twig on every token and the output passes the same checks, apart from elements opened or closed
  in different Twig branches and a few templates with invalid HTML.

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

The grammar in `src/twig` is not vendored, because Twig's parser is PHP and builds Twig's own nodes
without source offsets. It is a TypeScript port of the Twig 3.30 parser that builds ESTree nodes
with exact ranges instead. Twig is licensed under the BSD 3-Clause License, kept in
[`third_party/twig/LICENSE`](third_party/twig/LICENSE) and named in [NOTICE](NOTICE).

| Our file | Twig 3.30 source (`src/` in [twigphp/Twig](https://github.com/twigphp/Twig/tree/v3.30.0)) |
|---|---|
| `src/twig/expression-grammar.ts` | `ExpressionParser/Infix/*`, `ExpressionParser/Prefix/*` apart from literals, `ExpressionParser/Infix/ArgumentsTrait.php` |
| `src/twig/literal-grammar.ts` | `ExpressionParser/Prefix/LiteralExpressionParser.php` (strings, sequences and mappings) |
| `src/twig/operators.ts` | operator precedences in `ExpressionParsers.php` and `Extension/CoreExtension.php` |
| `src/twig/tag-grammar.ts` | `TokenParser/{If,Do,With,Set,For,Macro,Block,Include,Embed}TokenParser.php` |
| `src/twig/token-stream.ts` | `TokenStream.php` and `Token.php` (`expect`, its message and the token names) |
| `src/twig/tag-structure.ts` | `Parser.php` (`subparse` and the tag stack) |

Run `npm run golden:twig` after bumping Twig. Its block verdicts show where the port and Twig differ.

## Vendored code

twig-lexer is kept as a fork: the upstream files byte for byte in
`third_party/twig-lexer/pristine`, every change a separate patch with a
[DEP-3](https://dep-team.pages.debian.net/deps/dep3/) header in `third_party/twig-lexer/patches`, and
[`third_party/twig-lexer/UPSTREAM.md`](third_party/twig-lexer/UPSTREAM.md) listing each change and
the test that proves it. `npm run vendor:check` fails if the shipped copy ever differs from pristine
plus patches. CI runs it, and the upstream test suite, on every pull request.

It is version 1.0.0 (`src/lexer`), a TypeScript port of Twig's lexer that has not been released
since April 2024, brought up to Twig 3.30.

## Copied code

`src/html-parser` started as a copy of [es-html-parser](https://github.com/yeonjuan/es-html-parser)
0.3.2, the HTML parser behind html-eslint. It is this package's own code now and is edited in place.
It treats Twig blocks by kind and position, closes back to an open element further up, and
reports the markup problems it reads past. Its tree keeps the node types and property names
html-eslint rules and better-tailwindcss read. es-html-parser is licensed under the MIT License, kept
in [`third_party/es-html-parser/LICENSE.md`](third_party/es-html-parser/LICENSE.md) and named in
[NOTICE](NOTICE).

## Development

Run these from the repository root; see the [root README](https://github.com/alannapieralski/twig-lint#readme) for the rest.

| Command | What it does |
|---|---|
| `npm test -w twig-eslint-parser` | Unit, parity and ESLint tests. |
| `npm run typecheck -w twig-eslint-parser` | Type-checks the lexer and the HTML parser (with their upstreams' settings) and everything else (strict). |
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
