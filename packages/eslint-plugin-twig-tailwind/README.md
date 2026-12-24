# eslint-plugin-twig-tailwind

Lint Tailwind CSS classes in Twig and Drupal templates. This plugin does nothing without
[`eslint-plugin-better-tailwindcss`](https://github.com/schoero/eslint-plugin-better-tailwindcss),
which it needs as a peer dependency: it is the glue between
[`twig-eslint-parser`](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser),
which reads Twig, and
[`eslint-plugin-better-tailwindcss`](https://github.com/schoero/eslint-plugin-better-tailwindcss),
which checks the classes. It adds the selectors that find classes inside Twig expressions (and, with an
extra config, Drupal's), and rules that keep Twig out of class values.

```twig
{% set classes = ['gap-fl-sm', 'grid-cols-1'] %}
<div{{ attributes.addClass(classes).addClass('md:grid-cols-2') }}>
  {% include 'numiko:card' with { classes: ['w-full'] } only %}
</div>
```

## Installation

```sh
npm install --save-dev eslint-plugin-twig-tailwind eslint eslint-plugin-better-tailwindcss@4.8.0 tailwindcss
```

Requires Node.js 20.19, 22.13 or 24 and later, ESLint 8.57, 9 or 10 (flat config) and eslint-plugin-better-tailwindcss 4.8.0.
The package is ESM only. `twig-eslint-parser` is installed with it.

## Usage

```js
// eslint.config.js
import twigTailwind from 'eslint-plugin-twig-tailwind';

export default [
  twigTailwind.createConfig({ drupal: true }), // leave drupal out for plain Twig projects
  {
    files: ['**/*.twig'],
    settings: {
      'better-tailwindcss': { entryPoint: 'src/css/style.css' },
    },
  },
];
```

If better-tailwindcss is not installed, loading the plugin fails with an error that names it.

Each release supports only the better-tailwindcss versions in its `peerDependencies`. A new
better-tailwindcss release is added there once it has been tested, so a newer one may not be
supported yet.

`createConfig()` takes two options, both optional:

| Option | Default | Effect |
|---|---|---|
| `drupal` | `false` | Adds `DRUPAL_SELECTORS`, so Drupal's `addClass()` and `removeClass()` are linted (see [What gets linted](#what-gets-linted)) |
| `selectors` | `[]` | Extra [better-tailwindcss selectors](https://github.com/schoero/eslint-plugin-better-tailwindcss/blob/main/docs/configuration/advanced.md), added to the built-in ones instead of replacing them |

An unknown option, or an option of the wrong type, throws when the config is built.

`twigTailwind.configs.recommended` and `twigTailwind.configs.drupal` are the same configs built
with `createConfig()` and `createConfig({ drupal: true })`.

The config applies to `**/*.twig` and sets:

- `twig-eslint-parser` as the parser, with `ignoreInterpolatedAttributes: ['class']`;
- the `twig-tailwind/twig` processor, which drops better-tailwindcss reports whose fix would break Twig, and
  every fix in a template with a parse error
  (see [Known limitations](#known-limitations));
- better-tailwindcss's selectors plus `TWIG_SELECTORS`, then `DRUPAL_SELECTORS` and your `selectors`
  when asked for;
- better-tailwindcss's recommended rules;
- `better-tailwindcss/enforce-canonical-classes` off. It can merge classes in a way that changes
  the page, such as `text-sm leading-snug md:text-lg` into `text-sm/snug md:text-lg`, which loses
  the line height from `md` up. To use it, turn it on as `['warn', { collapse: false }]`;
- [`twig-tailwind/no-twig-interpolation`](docs/rules/no-twig-interpolation.md) as a warning;
- every ESLint core rule to `'off'`, so put this config after any config that turns them on (see
  [`CORE_RULES_OFF`](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser#usage)).

ESLint merges `settings`, so your `entryPoint` sits next to the selectors instead of replacing
them. Override any rule in your own config object as usual.

Rules can be switched off from a template with [ESLint directives in Twig comments](https://github.com/alannapieralski/twig-lint/tree/main/packages/twig-eslint-parser#usage).

### Path aliases

Tailwind resolves `@import` with relative paths and package names only. If your CSS imports
through bundler aliases such as Vite's `@css/...`, point better-tailwindcss's `tsconfig` setting at
a tsconfig whose `paths` define the same aliases, and keep `entryPoint` on your real stylesheet:

```js
settings: {
  'better-tailwindcss': { entryPoint: 'src/css/style.css', tsconfig: 'tsconfig.json' },
},
```

An import Tailwind cannot resolve is loaded as empty without an error, so the classes it defines
are reported as unknown. That is usually the first sign an alias is missing.

## What gets linted

| Twig | Selector |
|---|---|
| `class="..."` without Twig inside. [`no-twig-interpolation`](docs/rules/no-twig-interpolation.md) reports the others | better-tailwindcss defaults |
| `{% set class = '...' %}`, `{% set classes = [...] %}`, `{% set title_class = '...' %}`, `{% set bgColorClass = '...' %}` | `TWIG_SELECTORS`: variables named `class` or `classes`, or ending in `_class`, `_classes`, `Class` or `Classes` |
| `{% include 'x' with { classes: [...] } %}`, `{ wrapper_classes: '...' }`, `{ attrs: { class: '...' } }` | `TWIG_SELECTORS`: a hash value under such a key, passed to `include`, `embed`, a function such as `create_attribute()`, or a filter such as `merge` |
| `{% set classes = classes\|merge([...]) %}` | `TWIG_SELECTORS`: strings merged into a variable with such a name |
| `attributes.addClass(...)`, `.removeClass(...)`, including every call in a chain | `DRUPAL_SELECTORS` (`drupal: true`): matched by method name, on any object |

better-tailwindcss's default selector for variables named `style` or `styles` is left out, since
in Twig those usually hold inline CSS or a variant name rather than classes.

Classes in these places are not linted, and nothing reports them:

| Twig | Why |
|---|---|
| `attributes.setAttribute('class', ...)` | A selector cannot tell its `class` calls from every other attribute it sets |
| `{% set classes = size\|default('...') %}`, `{% set classes = ['...']\|join(' ') %}`, and any filter other than `merge` or function whose result is stored | The selectors do not look inside a call. Strings after `??`, `?:` and `? :` are linted |
| `{% set card = { class: '...' } %}`, `{% with { classes: '...' } %}`, `{% set classes = { a: '...' } %}` | A hash is only read when it is passed to `include`, `embed`, a function or a filter |
| `{% set size, classes = 1, '...' %}` | Only a tag that sets one variable is matched by name |
| `{% set classes %}...{% endset %}` | The body is markup, not a string |
| `{% macro card(classes = '...') %}`, `{% for class in ['...'] %}` | These names are not set with `{% set %}` |

To lint classes in places of your own, such as a Twig function from a custom extension, pass
them in `selectors`:

```js
twigTailwind.createConfig({
  drupal: true,
  selectors: [{ kind: 'callee', name: '^pattern_classes$', match: [{ type: 'strings' }] }],
}),
```

Use the `selectors` option rather than a `selectors` setting of your own: ESLint replaces arrays
in `settings` instead of merging them, so the setting would drop every built-in selector.
`TWIG_SELECTORS` and `DRUPAL_SELECTORS` are exported as plain better-tailwindcss selector objects for
anyone who still wants to build the whole list by hand.

## Rules

| Rule | Description | Recommended |
|---|---|---|
| [`no-twig-interpolation`](docs/rules/no-twig-interpolation.md) | Disallow Twig interpolation in attributes and strings | warn |

## Known limitations

- **Strings with `#{ }`** are not checked, because better-tailwindcss reads `#{` as a class. Use an array
  such as `['flex', modifier]` instead.
  [`no-twig-interpolation`](docs/rules/no-twig-interpolation.md) reports these strings.
- **Class lists inside Twig strings are never wrapped** by
  `better-tailwindcss/enforce-consistent-line-wrapping`, whatever options you give it: a string split over
  lines stops `removeClass()` matching. Split a long list into more array items by hand.
- **Lists grouped with [CUBE CSS](https://cube.fyi) `[ ]` and `|` separators** are not checked for order or
  wrapping, because the fix would move classes out of their group. Fixes to a single class still apply.
- **A template with a parse error** is never fixed.
  [`twig-html/no-parse-errors`](../eslint-plugin-twig-html/docs/rules/no-parse-errors.md) reports the error. The
  parser's `rawContentTags` option is not known here, so markup inside those tags can count as an error, or
  an error it causes can be missed.
- **Your own processor for `.twig` files** replaces `twig-tailwind/twig`, since ESLint applies one per file,
  and the cases above are then reported and fixed.
- **Classes built by concatenation** (`'c-grid--' ~ count ~ '-items'`) are only partly visible:
  the fixed fragments are separate strings, and the recommended config reports them with
  `better-tailwindcss/no-concatenated-classes`.
- **Classes computed in PHP** (preprocess functions) are not in the template and cannot be seen.
- **Twig blocks the parser could not read** are left out of the tree, so the classes inside them are
  skipped. [`twig-html/no-parse-errors`](../eslint-plugin-twig-html/docs/rules/no-parse-errors.md)
  reports them.
- **Oxlint** cannot run these rules on Twig: it does not support custom HTML parsers yet.

## Licence

Apache License 2.0. See [LICENSE](LICENSE).
