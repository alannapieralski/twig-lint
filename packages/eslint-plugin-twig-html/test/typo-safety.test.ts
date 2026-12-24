import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import twigHtml from '../src/index.js';
import { describePage } from './support/describe-page.js';

const LINTER = new Linter();
const CONFIG = [twigHtml.configs.recommended];
const MARKS = ['<', '>', '"', "'", '{', '}', '%', '#', '/', '=', '-'];
const REPLACEMENT_MARKS = ['>', '"', '{', '=', '/'];

const TEMPLATES = [
  "<div class='a' id=\"b\" {{ attributes }}>\n<a href='{{ url }}' title=\"c\" lang=en>{{ label }}</a>\n</div>",
  "{% if a %}\n<p class='b'>{# note #}{{ c|default(\"d\") }}</p>\n{% endif %}\n<!-- e -->\n<img src='f' alt='' />",
  "{% set classes = [\n\"a\",\n'b'\n] %}\n<ul{{ attributes.addClass(classes) }}>\n<li data-x='{\"y\": 1}'>z</li>\n</ul>",
];

type Typo = {
  readonly name: string;
  readonly code: string 
};

const fix = (code: string) => LINTER.verifyAndFix(code, CONFIG, 'page.html.twig').output;

function typosAt(template: string, offset: number): Typo[] {
  const mark = template[offset] as string;
  const before = template.slice(0, offset);
  const after = template.slice(offset + 1);
  const replacements = REPLACEMENT_MARKS.filter((replacement) => replacement !== mark);

  return [
    {
      name: `no ${mark} at ${offset}`,
      code: before + after 
    },
    {
      name: `${mark} twice at ${offset}`,
      code: before + mark + mark + after 
    },
    {
      name: `space before ${mark} at ${offset}`,
      code: `${before} ${mark}${after}` 
    },
    ...replacements.map((replacement) => ({
      name: `${replacement} for ${mark} at ${offset}`,
      code: before + replacement + after 
    })),
  ];
}

function findEveryTypo(template: string): Typo[] {
  return [...template].flatMap((character, offset) => (MARKS.includes(character) ? typosAt(template, offset) : []));
}

function isSamePage(code: string, fixedCode: string): boolean {
  return (['', ' '] as const).every((printedByTags) => describePage(code, printedByTags) === describePage(fixedCode, printedByTags));
}

describe('--fix on a template with a typo', () => {
  it.each([
    ['an open tag with no >', "<div id='a'\n<p>b</p>\n</div>"],
    ['a quote left after a Twig print', "<a id='a' {{ attributes }}\">b</a>"],
    ['a quote missing after a value', '<a class="b id=\'a\' title="c">d</a>'],
    ['an = missing before a value', "<a id='a' class\"b\">c</a>"],
    ['a stray = before a value', "<a id='a' =\"b\">c</a>"],
    ['a brace replaced by =', "<div id='a' ={ attributes }}>b</div>"],
    ['a closing tag with another name', "<p id='a'>b</h3>"],
    ['one closing tag too many', "<div id='a'>\nb\n</div>\n</div>"],
    ['a closing tag missing', "<div id='a'>\n<span>b\n</div>"],
    ['a doubled <', "<ul id='a'>\n<<li>b</li>\n</ul>"],
    ['the same attribute twice', "<input class='a' name=\"b\" class=\"c\">"],
    ['a comma missing between strings', "{% set a = [\n'b'\n'c'\n] %}\n<p id='a'>b</p>"],
    ['a closing bracket too many', "<div{{ attributes.addClass('a')) }} id='b'>c</div>"],
    ['a ~ missing between values', "<p id='a'>{{ b c }}</p>"],
    ['a Twig brace missing', "<p id='a'>{{ b }</p>"],
    ['a Twig tag never closed', "{% if a %}\n<p id='a'>b</p>"],
  ])('reports %s and changes nothing in the file', (_, code) => {
    const reportedRules = LINTER.verify(code, CONFIG, 'page.html.twig').map(({ ruleId, fatal }) => (fatal ? 'parsing error' : ruleId));

    expect(reportedRules.some((rule) => rule === 'parsing error' || rule === 'twig-html/no-parse-errors')).toBe(true);
    expect(fix(code)).toBe(code);
  });

  it('fixes the file once the typo is gone', () => {
    expect(fix("<p id='a'>b</p>")).toBe('<p id="a">b</p>');
  });

  it.each(TEMPLATES)('keeps the page the same whichever mark is wrong in %j', (template) => {
    const typosThatChangeThePage = findEveryTypo(template).filter(({ code }) => !isSamePage(code, fix(code)));

    expect(typosThatChangeThePage).toEqual([]);
  });
});
