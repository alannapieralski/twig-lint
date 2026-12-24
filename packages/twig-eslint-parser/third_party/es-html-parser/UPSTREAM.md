# es-html-parser (copied and changed)

```
Name:              es-html-parser
URL:               https://github.com/yeonjuan/es-html-parser
Version:           0.3.2
Revision:          0dd4a9c3aee1674111c9fcc10be76acf4a37163d
License:           MIT
License File:      LICENSE.md
Copyright:         YeonJuan
Update Mechanism:  Manual
```

es-html-parser keeps a template as one opaque character. That works in text and attribute values,
but not for Twig inside a tag name, between attributes or touching an attribute name. The code in
`src/html-parser` is our own copy, edited in place.

## Where it reads markup differently, and why

Keep these when changing the parser or copying a fix from upstream. Each one is covered in
`test/parser/parse-for-eslint.test.ts` or `test/parser/diagnostics.test.ts`.

### Twig

| What it does | What goes wrong otherwise |
|---|---|
| Every tokenizer state reads Twig through one `parseTemplate` hook: a print continues what it touches, a Twig tag stands alone, a comment is nothing, and inside content all three are content | States that match on their buffer see the Twig text, so a Twig string holding `</script>` ends a script |
| Twig touching a tag name stays in the open tag start, and the name is the letters before it | The name would depend on what the Twig prints, which the parser must not guess |
| When no open element has a closing tag's name, and it or the innermost open element is named by Twig alone, the two are paired | `<{{ tag }}>x</div>` and `<div>x</{{ tag }}>` are reported, although the Twig may print the right name |
| Drupal's placeholder elements are void (`voidElements`) | `<head-placeholder token="...">` is never closed and takes in the markup after it |
| `/>` closes any element | The XML templates Drupal renders, such as RSS and OPML, end up with unclosed elements |

### Tags and attributes

| What it does | What goes wrong otherwise |
|---|---|
| A tag name is read once and carried on the token, and elements pair by it | `</ div>` and `</d iv>` close a `div`, `</div class>` does not, and `</{{ Tag }}>` closes `<{{ tag }}>` |
| `<` opens a tag only before an ASCII letter or a print | `x <3` opens a tag |
| Token types are looked up in a `Map` | `<constructor>` finds a property of `Object` and crashes the parser |
| Only whitespace and `>` end an unquoted value | `href=/home` loses its value and `href=a/b` is read as `href=a` |
| A quote or `<` in an attribute name or unquoted value is read as part of it and reported | A `<` in an open tag throws, so no rule runs on the file |
| A `=` with no attribute name before it starts a name, as in a browser, and is reported | It gives a value with no name, which `quotes` rewrites |
| A `/` that `>` does not follow is ignored and not reported, as in a browser | The attributes after it go into the end of the open tag |

### Content and the end of the file

| What it does | What goes wrong otherwise |
|---|---|
| One raw-text handler ends script, style and raw-text elements, at `</name` followed by whitespace, `/` or `>` | `"</"` in a script goes into its closing tag, `</b ` leaves a textarea open, and `</script x>` does not end a script |
| Comments end at `-->` with any extra dashes and at `--!>`, and `<!-->` and `<!--->` are empty comments | Each leaves the comment open to the end of the file |
| `<![CDATA[ ]]>`, `<? ?>` and other `<!...>` are comments. Unlike in a browser, the first two end at `]]>` and `?>`, and `<?php` and `<?=` may run to the end of the file | Their content is read as markup, so fixes change it |
| A closing tag closes back to the matching open element. Unlike a browser, it does not stop at block elements | One element that is never closed takes in every later closing tag |
| An element that is never closed ends where its last child ends | Its range stops at its open tag while its children run past it |
| At the end of the file every state emits what it has read | The rest of a file after an unterminated `<!--` or `<script>` is in no node |
| Problems are recorded where the grammar meets them, as codes and facts without wording | They have to be worked out again from the finished tree |
