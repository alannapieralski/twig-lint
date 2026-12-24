# twig-html/quotes

Enforce one quote style for HTML attribute values and another for Twig strings.

Enabled as a warning in `configs.recommended`. Fixable.

## Rule details

### Overview

A Twig template holds two kinds of quoted text, and this rule sets the style of each separately:
HTML attribute values get double quotes by default, and Twig string literals get single quotes. With
the defaults, a Twig string inside an attribute uses the other quote, unless it contains one itself,
so `class="{{ 'a' }}"` reads clearly.

Examples of **incorrect** code:

```twig
<a class='flex' href={{ url }}>{{ "Home"|t }}</a>

{% include "@theme/card.html.twig" with { "title": title } %}
```

Examples of **correct** code:

```twig
<a class="flex" href="{{ url }}">{{ 'Home'|t }}</a>

{% include '@theme/card.html.twig' with { 'title': title } %}

<a title='Say "hi"'>{{ "it's" }}</a>
```

### HTML attribute values

- Attributes left out of the AST by the parser option `ignoreInterpolatedAttributes`, such as `class`
  under `eslint-plugin-twig-tailwind`'s recommended config, are still checked.
- An unquoted value is wrapped in quotes only when it is plain text without quotes, `=`, `<`, `>` or
  backticks.

### Twig strings

- Strings are also checked where the parser builds no tree: in tags such as `{% trans %}` and
  `{% cache %}`, and in Twig inside `<script>`, `<style>` and HTML comments.
- The rule removes escapes a new quote makes unnecessary, so `'it\'s'` becomes `"it's"`. It never adds one.

## What it skips

### Left alone

The rule never changes what a template renders. It does not report:

| Skipped | Why | Setting |
|---|---|---|
| A value or string that contains the wanted quote, such as `title='say "hi"'` or `{{ "it's" }}` | Switching would need an escape | Built in |
| With `twig: 'single'`, a double-quoted Twig string that interpolates, such as `"a #{b}"` | Only double quotes interpolate | Built in |
| With `twig: 'double'`, a single-quoted Twig string containing `#{` | Double quotes would start interpolating it | Built in |
| Attributes of `<script>` and `<style>` tags | The elements are left as written | Built in |
| Quotes in text, comments, `<script>` and `<style>` content, and `<textarea>` and `<title>` text, and DOCTYPE identifiers | They have no meaning to HTML | Built in |
| Strings in `{# #}` comments and `{% verbatim %}` | They are text to Twig | Built in |
| The attributes of tags inside the body of a Drupal `{% trans %}`, or of its `{% plural %}` section | Drupal builds the translation key from the text between the tags, so changing a quote loses the stored translations | Built in |

### Reported but not fixed

- **Anything in a template with a parse error.** [`no-parse-errors`](no-parse-errors.md) says why.
- **An attribute whose value opens a Twig block that another attribute closes**, such as
  `class='a{% if x %}' data-x='{% endif %}'`. Fixing one half on its own would split the branch.
- **A quoted value holding Twig that prints**, such as `{{ x }}`, `{{ 'Say "hi"'|t }}`, `|raw` or
  `{% include %}`. Drupal markup, `|raw` and included templates are not escaped and may print the new
  quote. Only comments and `if` and `for` tags (with their `else`, `elseif` and end tags) are allowed
  around the value's text.
- **An unquoted value holding any Twig**, such as `data-id={{ id }}` or
  `class={% if a %}"a"{% else %}'b'{% endif %}`, since that Twig may print spaces, attributes or quotes
  of its own.
- **An attribute in an open tag the parser could not read cleanly**, such as `<li id=b<span>`, where
  the `li` open tag has no `>` of its own, a tag with a quote left in an attribute name or a
  `=` with no name before it, or a tag with no `>` before the end of the file, since the parser has misread where that tag ends.
  [`no-parse-errors`](no-parse-errors.md) reports the tag itself.

## Options

| Option | Default | Description |
|---|---|---|
| `html` | `'double'` | `'double'` or `'single'`: the quote around HTML attribute values. |
| `twig` | `'single'` | `'single'` or `'double'`: the quote around Twig strings. |

```js
'twig-html/quotes': ['warn', { html: 'double', twig: 'single' }],
```

## Compared with `@html-eslint/quotes`

The HTML half follows [`@html-eslint/quotes`](https://html-eslint.org/docs/rules/quotes). Checked against
`@html-eslint/eslint-plugin` 0.67 running on Twig through `twig-eslint-parser`:

| | `@html-eslint/quotes` | `twig-html/quotes` |
|---|---|---|
| Options | `'double'` or `'single'`, then `enforceTemplatedAttrValue` | `{ html, twig }` |
| Unquoted value | Reported and wrapped | Reported, and wrapped when that cannot change the output |
| Value containing a template | Skipped unless `enforceTemplatedAttrValue`, which then fixes `class='{{ x }}'` whatever the Twig prints | Always checked, but fixed only when the Twig cannot print a quote: `class='a{% if b %}c{% endif %}'` is fixed, `class='{{ x }}'` is only reported |
| Twig strings | Not read | Checked with their own style |
