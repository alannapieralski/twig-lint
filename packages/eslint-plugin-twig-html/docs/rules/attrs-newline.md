# twig-html/attrs-newline

Put each attribute of a tag with many attributes on its own line.

Enabled as a warning in `configs.recommended`. Fixable.

## Rule details

### Overview

A tag with more attributes than `ifAttrsMoreThan` (by default 1, so two or more) is laid out with one
attribute per line, and its closing `>` or `/>` goes on its own line. The rule only places line
breaks: [`twig-html/indent`](indent.md) indents the lines it creates.

Examples of **incorrect** code:

```twig
<button type="button" class="flex items-center" aria-controls="accordion-{{ id }}">

<button type="button"
        class="flex items-center"
        aria-controls="accordion-{{ id }}">
```

Examples of **correct** code:

```twig
<button
  type="button"
  class="flex items-center"
  aria-controls="accordion-{{ id }}"
>

<a href="{{ url }}">
```

### What counts as one attribute

- **Twig touching the end of the tag name**, such as `<div{{ attributes }}`, is part of the tag. It is not
  counted and stays on the tag's line, because a line break could split a name the Twig builds. Put a
  space before it to have it counted and moved.
- **A Twig block around attributes**, such as `{% if checked %}checked disabled{% endif %}`, counts as one
  and stays on one line.
- **Attributes that touch**, such as `data-a{% if b %}-c{% endif %}="1"`, count as one, because Twig may
  print them as one name. A closing quote ends an attribute, so `id="a"class="b"` counts as two.

### Working with other rules

Keep [`indent`](indent.md) on, as `configs.recommended` does. Without it the new attribute lines stay
at the tag's own indentation.

## What it skips

### Left alone

| Skipped | Why | Setting |
|---|---|---|
| Tags at or under the threshold, however they are written | The rule does not normalise them | `ifAttrsMoreThan`, default `1` |
| Elements in `ignores`, and every tag inside them | Inline SVG puts many short tags on one line, and one attribute per line would make it much longer for no gain | `ignores`, default `['svg']` |
| `<script>` and `<style>` elements | The whole element is left as written | Built in |
| `textarea` and `title` content | It is text, so the rule never reads markup there | Built in |
| The body of a Drupal `{% trans %}`, and of its `{% plural %}` section | Drupal builds the translation key from the text between the tags, so any change to its whitespace or quotes loses the stored translations | Built in |

### Reported but not fixed

- **Anything in a template with a parse error.** [`no-parse-errors`](no-parse-errors.md) says why.
- **A tag with anything other than whitespace between two attributes**, such as a Twig comment or
  a stray `/`. A fix would have to move or drop it.
- **An open tag the parser could not read cleanly**: a quote or `<` left in an attribute name or an
  unquoted value (`<li class="a" id=b<span>`), or a `=` with no name before it. The parser misreads where the tag ends, and splitting
  what it read onto separate lines could break the next tag.
  [`no-parse-errors`](no-parse-errors.md) reports the tag itself.

### Not checked at all

- **A tag where a Twig block opens or branches without closing inside the tag.** The tag has a
  different shape on each branch.
- **An open tag with no `>` before the end of the file.** There is no `>` to lay out.
  [`no-parse-errors`](no-parse-errors.md) reports it as `eof-in-tag`.

## Options

| Option | Default | Description |
|---|---|---|
| `ifAttrsMoreThan` | `1` | Lay out a tag once it has more attributes than this. `0` lays out every tag that has an attribute. |
| `closeStyle` | `'newline'` | `'newline'` puts `>` or `/>` on its own line; `'sameline'` keeps it after the last attribute, with one space before `/>`. |
| `ignores` | `['svg']` | Leave tags inside these elements, and the elements themselves, alone. Setting it replaces the list; `[]` lays SVG out too. |

```js
'twig-html/attrs-newline': ['warn', { ifAttrsMoreThan: 2, closeStyle: 'sameline' }],
```

`configs.recommended` skips `**/*.svg.twig` for the same reason the rule leaves inline SVG alone. The
skipped files get no parser either, so to lint them anyway, reuse the recommended config's parser
and `files` setting for them and let the rule into SVG:

```js
// eslint.config.js
import twigHtml from 'eslint-plugin-twig-html';

export default [
  twigHtml.configs.recommended,
  {
    ...twigHtml.configs.recommended,
    files: ['**/*.svg.twig'],
    ignores: [],
    rules: { 'twig-html/attrs-newline': ['warn', { ignores: [] }] },
  },
];
```

## Compared with `vue/max-attributes-per-line`

The rule follows the layout `vue/max-attributes-per-line`, `vue/first-attribute-linebreak` and
`vue/html-closing-bracket-newline` produce, so `.vue` and `.twig` files look alike. Checked against the
`flat/recommended` preset of eslint-plugin-vue 10:

| | `vue` | `twig-html/attrs-newline` |
|---|---|---|
| Tag at or under the threshold | Still checked: a multi-line tag is normalised | Left alone, however it is written |
| Attribute order | `vue/attributes-order` reorders them | Never reorders |
| Self-closing void tag (`<img />`) | `vue/html-self-closing` removes the `/` | Keeps `/>` and puts it on its own line |

## Compared with `@html-eslint/attrs-newline`

Checked against `@html-eslint/eslint-plugin` 0.67 running on Twig through `twig-eslint-parser`:

| | `@html-eslint/attrs-newline` | `twig-html/attrs-newline` |
|---|---|---|
| Threshold | More than 2 attributes | More than 1 |
| Options | `ifAttrsMoreThan`, `closeStyle`, `maxLen`, `skip`, `inline` | `ifAttrsMoreThan`, `closeStyle`, `ignores` |
| Twig block around attributes | Each Twig tag is an attribute of its own, so `{% if %}` and `{% endif %}` get their own lines and the block is split | The block stays together on one line |
| Twig comment between attributes | Dropped by the fix, which rebuilds the tag from the attributes it parsed | Reported, not fixed |
| Inline SVG | Laid out unless `skip` lists `svg` | Skipped by default |
