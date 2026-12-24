# twig-html/no-parse-errors

Report markup and Twig the parser read past but that a browser or Twig would treat as an error.

Enabled as a warning in `configs.recommended`. Not fixable.

## Rule details

### Overview

The parser does not stop at every mistake. It reads on, notes the mistake in the `diagnostics` list
of its services, and the other `twig-html` rules skip what they cannot read safely, such as an open
tag with no `>`. This rule reports each noted mistake, so a skipped tag or block is never silent.

Examples of **incorrect** code:

```twig
<ul class="list">
  <li>One</li>
</div>

<p>{{ title subtitle }}</p>

{% if items %}
  <p>{{ item }}</p>
{% else %}
  <p>None</p>
{% elseif other %}
{% endif %}
```

Examples of **correct** code:

```twig
<ul class="list">
  <li>One
  <li>Two
</ul>

<p>{{ title ~ subtitle }}</p>

{% if items %}
  <p>{{ item }}</p>
{% elseif other %}
  <p>{{ other }}</p>
{% else %}
  <p>None</p>
{% endif %}
```

### Working with other rules

- **A template with any parse error is never fixed**, by these rules or by
  `eslint-plugin-twig-tailwind`, because a mistake in one place can change how the rest is read. The other
  rules still report. Switching a code off hides the report and does not bring the fixes back.
- **The other `twig-html` rules skip parts of a tag with `eof-in-tag`,
  `unexpected-character-in-attribute-name`, `unexpected-character-in-unquoted-attribute-value` or
  `unexpected-equals-sign-before-attribute-name`.** `quotes` and `attrs-newline` may still report it, and
  `indent` and `multiline-html-element-content-newline` leave the element's content alone.
- **A `<![CDATA[ ]]>` section, an `<?xml ?>` or `<?php ?>` block and a declaration such as `<!foo>` are read as
  comments**, so the other rules leave the HTML inside them alone.
- **A comment or raw-text element that runs to the end of the file holds the rest of the file as its
  text**, as in a browser, so the other rules leave that text alone. `indent` also leaves alone a
  tag cut off by the end of the file.
- **`x-unparsed-twig` is the only report of a Twig block the parser could not read.** Such a block is
  left out of the tree, so `eslint-plugin-twig-tailwind` never sees the classes inside it.

## What it skips

### Left alone

| Skipped | Why | Setting |
|---|---|---|
| The closing tag of a void element, such as `</link>` or `</br>` | RSS and other XML templates close elements that HTML leaves open | Built in |
| An element whose end tag HTML lets you leave out (`li`, `p`, `td`, `tr`, `option` and the like) | The browser closes it | Built in |
| A closing tag inside `{% if %}`, `{% for %}`, `{% guard %}` or `{% trans %}`, and an element that opens or closes in a branch of one | The markup there may render differently or not at all, and the parser reads every branch as one document, so it cannot tell which branch closes the element | Built in |
| A closing tag inside `{% verbatim %}`, and an element that opens or closes across its edge | Its content is usually client-side template syntax, such as Handlebars or Mustache, whose own conditions can open an element in one branch and close it in another | Built in |
| A closing tag named like an element that an earlier closing tag closed across one of the blocks above, so that the element opens on one side of the block's edge and closes on the other | The branch may have taken the element this tag was meant to close | Built in |
| A problem in an open tag where a Twig block opens or branches without closing inside the tag | Each branch renders a different tag, and the parser reads them as one | Built in |
| A quote in an unquoted value after a Twig tag, as in `class={% if a %}"x"{% else %}"y"{% endif %}` | The Twig tag decides the quoting | Built in |
| A closing tag and the innermost open element when either is named by Twig alone, as in `<{{ tag }}>x</div>`, and no open element has the closing tag's name | What the Twig prints is unknown | Built in |
| A problem whose code is switched off | You chose not to hear about it | Each code, default `true` |

### Not checked at all

- **A `/` in an open tag that is not followed by `>`,** such as `<img src="a" / alt="b">`. A browser
  ignores it.
- **Unknown Twig tags, filters, functions and tests.** Which ones exist depends on the extensions the
  site loads, such as Drupal's modules, so they cannot be known from the template.
- **Twig that can be read but that Twig refuses to compile.** The rule reports only blocks the parser
  cannot read, and leaves the rest to Twig, such as `{% set true = 1 %}` or a macro default that is not
  constant (`{% macro m(a = b) %}`).
- **Errors that stop the parser.** The parser throws, ESLint shows one parsing error for the file, and
  no rule runs: Twig that cannot be tokenised (an unclosed `{{`, `{%`, `{#`, bracket or string), Twig
  tags that do not pair up (a stray `{% endif %}`).
- **An HTML element written as self-closing, such as `<div />`.** The parser reads `/>` as closing
  any element, as the XML templates Drupal renders (RSS, OPML) need, so a closing tag after it is
  reported as `x-invalid-end-tag`, not the `/`. When an earlier tag of that name ended with `/>`, the
  message names it, because browsers ignore `/>` on such an element and keep it open.

### Known gaps

- **Unmatched closing tags, unclosed elements and repeated attributes inside `{% if %}`, `{% for %}` and
  the other branching blocks are not reported**, because the parser reads every branch as one document.
- A missing space between attributes is not reported.
- A test with a two-word name that an extension adds, such as `a is instance of('X')`, is reported, because only Twig's own two-word tests are known.
- `<<li` is read as text, so the `li` and its attributes are lost. Only its closing tag is reported.
- A quote closed much later by another value's quote is only reported when it leaves a stray quote
  in an attribute name or an unquoted value.
- A tag that takes in the markup after it leaves that markup's closing tags unmatched, so
  `x-invalid-end-tag` follows the first report.
- A block name used twice in one template is not reported.
- More than one `{% extends %}`, or content outside blocks in a template that extends another, is not reported.
- Wrong arguments to `flush`, `deprecated`, `autoescape`, `guard` and `types` are not reported.

## Options

Each code is an option, `true` by default. Codes without a prefix are the HTML specification's names, and
codes that start with `x-` are the parser's own. Each report names its code in brackets.

| Option | Reported when | Example |
|---|---|---|
| `duplicate-attribute` | A tag repeats an attribute name, ignoring case. Browsers keep the first. Attributes in a Twig branch, or with Twig in the name, are never compared. | `<div class="a" class="b">` |
| `eof-in-comment` | A comment has no `-->`, or a `<![CDATA[` section, `<?xml` line or `<!` declaration has no end, before the end of the file. `<?php` and `<?=` may run to the end. | `<!-- note` |
| `eof-in-tag` | A tag has no `>` before the end of the file. | `<div class="a"` |
| `unexpected-character-in-attribute-name` | An attribute name holds a quote or `<`, usually from a wrong quote or a missing `=` or `>` before it. | `<button type"button">` |
| `unexpected-character-in-unquoted-attribute-value` | An unquoted value holds a quote or `<`, so the tag takes in the markup after it. | `<li id=b<span>x</span></li>` |
| `unexpected-equals-sign-before-attribute-name` | An open tag has a `=` with no attribute name before it. | `<a ="b">` |
| `x-invalid-end-tag` | A closing tag matches no open element. | `<p>a</p></div>` |
| `x-unclosed-element` | An element that needs a closing tag never gets one. | `<div><p>a</p>` |
| `x-misplaced-twig-tag` | `else`, `elseif` or `plural` sits where Twig rejects it. | `{% if a %}{% else %}{% elseif b %}{% endif %}` |
| `x-unparsed-twig` | The parser cannot read a `{{ }}` or `{% %}` block. The message says what it found and what it expected. No other rule reads inside the block. | `{{ title subtitle }}` |

An open tag gets at most one report, for the first problem in it. Its duplicate attributes are reported only
when the rest of the tag was read cleanly.

```js
export default [
  twigHtml.configs.recommended,
  { files: ['**/*.twig'], rules: { 'twig-html/no-parse-errors': ['warn', { 'x-unclosed-element': false }] } },
];
```

## Compared with `vue/no-parsing-error`

| `vue/no-parsing-error` | `twig-html/no-parse-errors` |
|---|---|
| Reports `duplicate-attribute` and `missing-whitespace-between-attributes` | Reports `duplicate-attribute`, except in a Twig branch. Does not report `missing-whitespace-between-attributes` yet |
| Does not report an unclosed element such as `<div><p>x` | Reports it as `x-unclosed-element`, except where HTML lets the end tag go or a Twig branch splits the element |
| Reports the closing tag of a void element (`</br>`) as `x-invalid-end-tag` | Skips it, for RSS templates |
| Part of every recommended preset, as an error | A warning in `configs.recommended` |
