---
paths:
  - "**/README.md"
  - "packages/*/docs/**/*.md"
---

# Docs structure

## What to write

- Explain briefly what it does in general, then the edge cases and limitations. The reader already
  expects it to work as described, so do not list what it handles well.
- Do not add an example, bullet or table row for each case a change starts to handle. Remove the
  limitation it fixes instead.
- Keep what a reader cannot guess: options, setup, exported names, and behaviour that differs from
  a browser, Twig or a similar rule.
- Do not describe how something is tested.

## Rule pages (`packages/eslint-plugin-twig-html/docs/rules/<rule>.md`)

Use these headings, in this order. Drop Options when the rule has none. Never add "When not to use
it" or a "Why not ..." heading: comparisons belong in the Compared with table.

```
# twig-html/<rule>
One sentence matching meta.docs.description.
Status line: severity in configs.recommended, fixable or not.

## Rule details
### Overview
### <Category>            one per aspect of the behaviour, broad to narrow
### Working with other rules   only when it applies

## What it skips
### Left alone           a table: Skipped, Why, Setting
### Reported but not fixed
### Not checked at all
### Known gaps            only what is still to build

## Options
## Compared with <model rule>
```

### Rule details

- **Overview:** two to four sentences saying what the rule does in plain terms, then the examples
  in `twig` fences: "Examples of **incorrect** code" and "Examples of **correct** code".
- **Categories:** only for behaviour a reader would not expect from the overview and examples. Drop a
  category with nothing left in it. When a rule has HTML and Twig cases (see `rule-folders.md`), name
  each category after the case it describes, from the most general behaviour to the most specific.
- **Bullets:** one behaviour per bullet, in one or two sentences.
- Edge cases that leave something unchecked go under What it skips, not inside Rule details.

### What it skips

- Every entry says what is skipped and why. Left alone means no report. Reported but not fixed
  means a report without a fix. Not checked at all means the rule does not run there.
- **Left alone is a table** with the columns Skipped, Why and Setting. Setting is either the option
  that controls the skip, with its default, or `Built in` when the user cannot change it. Every skip
  is one or the other, so a reader can tell which parts of a file they can bring back.
- An option's default holds only what the option controls. A skip that is always on is built in and
  never sits in a default list, even when the list would show it.
- Every rule option named in the Setting column has a row in the Options table. A parser option
  (`rawContentTags`) is named there and documented in the parser README.
- Reported but not fixed, Not checked at all and Known gaps stay bullets.
- Known gaps lists behaviour that is not built yet, one line each. Delete a line when it is built.
- Omit a subheading that has no bullets.

### Options

A table of option, default and effect, then one config snippet. Every option in the schema is in
the table. When each option is a kind of problem, the table also says when it is reported and gives
one example.

### Compared with

One table per model rule (for example `vue/html-indent` or `@html-eslint/quotes`), with the model on
the left and the rule under comparison on the right, one row per difference that matters. Leave out
what is the same. Check each row by running the model rule, not from memory. Omit the heading only when no
similar rule exists.

The model rules come from `@html-eslint/eslint-plugin` and `eslint-plugin-vue`. Neither is a dependency
of this repository, because only these tables need them. To check a table:

1. Install the version named above the table in a folder outside the repository:
   `npm install --ignore-scripts @html-eslint/eslint-plugin@0.67 eslint-plugin-vue@10`.
2. Run both rules on the same snippets, and compare the reports and the fixed output. Run
   `@html-eslint` rules on Twig with `twig-eslint-parser` as the parser, and `vue` rules on a `.vue` file
   with the `flat/recommended` preset.
3. When you check against a newer version, recheck every row of the table and update the version above
   it.

## Package READMEs

Installation, Usage, Rules (a table with one-line descriptions that link to the rule pages),
Known limitations (only gaps that cut across rules, one line each with a link), Licence. Rule
detail stays on the rule page.
