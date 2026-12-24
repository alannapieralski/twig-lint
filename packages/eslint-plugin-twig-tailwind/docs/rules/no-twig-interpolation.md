# twig-tailwind/no-twig-interpolation

Disallow Twig interpolation in attributes and strings.

Enabled as a warning by `createConfig()`.

## Rule details

`class="flex {{ modifier }}"` hides classes from every linter, because nothing can know what the Twig
produces. This rule reports Twig inside `class=""`, a Twig comment included, and Twig strings that interpolate with `#{ }`. Build the
list in an array instead, as in the correct examples below.

Every string with `#{ }` is reported, not only class lists. One inside an attribute the rule already
reports is not reported again.

Examples of **incorrect** code:

```twig
<div class="card {{ modifier }}">
<p class="flex {% if active %}font-bold{% endif %}">
{% set classes = "flex #{modifier} p-4" %}
```

Examples of **correct** code:

```twig
{% set classes = ['card', is_featured ? 'card--featured'] %}
{% set classes = ['flex', modifier, 'p-4'] %}
<div{{ attributes.addClass(classes) }}>

{% include 'numiko:card' with { classes: ['w-full', modifier] } only %}
```

## Options

| Option | Default | Description |
|---|---|---|
| `attributes` | `['class']` | Attribute names (case-insensitive) to check. Strings with `#{ }` are always checked. |

```js
'twig-tailwind/no-twig-interpolation': ['warn', { attributes: ['class', 'style'] }],
```
