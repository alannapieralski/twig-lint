import { pick } from './random.js';

type ElementTags = readonly [openTag: string, closeTag: string];

const CONTENT_PIECES = [
  'text', ' ', '\n', '\r\n', ' é ', ' 1 < 2 ', ' & ', '>', '"', "'",
  '<br>', '<br/>', '<wbr>', '<img src="a.png" alt="">', '<img src=x/>', '<input disabled value = "v">',
  '<svg viewBox="0 0 1 1"><path d="M0"/></svg>', '<table><tr><td>x</td></tr></table>',
  '<!-- note -->', '<!---->', '<!-- a --->', '<!DOCTYPE html>', '<!doctype html PUBLIC "a" \'b\'>',
  '<script>if (a < b && "</p>") {}</script>', '<script src="x"></script>', '<style>\na > b {}\n</style>',
  '<textarea>\n<b>x</b></textarea>', '<title>a <i> b</title>',
  '{{ a }}', '{# c #}', '{% include "x" %}', '<!-- {{ z }} -->', '<script>x = {{ y }};</script>', '<textarea>{{ v }}</textarea>',
];

const ELEMENTS: readonly ElementTags[] = [
  ['<div>', '</div>'], ['<div>', '</DIV>'], ['<DIV\nhidden>', '</div>'], ['<p class="a">', '</p>'], ['<p\n  a\n  b="1"\n>', '</p>'], ['<p\r\n  a="1"\r\n>', '</p>'],
  ["<span id=b title='c'>", '</span>'], ['<a href=/x/y?z=1&w=2>', '</a>'], ['<a href="a>b">', '</a\n>'], ['<ul>', '</ul>'],
  ['<li>', '</li >'], ['<x-el a b=c>', '</x-el>'], ['<constructor>', '</constructor>'], ['<button type=button>', '</button>'],
  ['<i a="1"b="2">', '</i>'], ['<i / a>', '</i>'], ['<b/ c>', '</b>'], ['<i a=\n"q">', '</i>'], ['<i b=1\n c=2\td>', '</i>'],
  ['<div{{ attributes }}>', '</div>'], ['<p class="{{ b }} x">', '</p>'], ['<{{ t }} id="i">', '</{{ t }}>'], ['<h{{ l }}>', '</h{{ l }}>'],
  ['<i {% if a %}b="1"{% endif %}>', '</i>'], ['<a href={{ u }}/x>', '</a>'], ['<i {{ attributes }} c>', '</i>'], ['<i data-{{ n }}="1">', '</i>'],
];

const MAX_DEPTH = 5;
const MAX_SIBLINGS = 4;

/**
 * Builds a template whose elements are all closed in order, so how it nests is never in doubt.
 *
 * @param random - Returns the next number from 0 up to 1.
 * @param depth - How many elements the content sits in.
 * @returns The template's source.
 */
export function buildNestedMarkup(random: () => number, depth = 0): string {
  const siblings = Array.from({
    length: 1 + Math.floor(random() * MAX_SIBLINGS) 
  }, () => {
    if (depth === MAX_DEPTH || random() < 0.5) {
      return pick(CONTENT_PIECES, random);
    }

    const [openTag, closeTag] = pick(ELEMENTS, random);

    return `${openTag}${buildNestedMarkup(random, depth + 1)}${closeTag}`;
  });

  return siblings.join('');
}
