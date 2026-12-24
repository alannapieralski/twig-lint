import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseForESLint } from '../../src/index.js';
import { describeMarkupTree } from '../support/describe-markup-tree.js';
import { compareWithHtmlOracle } from '../support/html-oracle.js';
import { twigRangesFromOwnLexer } from '../support/line-coverage.js';
import { checkParserOutput } from '../support/output-checks.js';
import { buildNestedMarkup } from '../support/random-markup.js';
import { createRandom } from '../support/random.js';
import type { ParserOptions } from '../../src/index.js';

const fixturesDirectory = new URL('../fixtures/html/', import.meta.url);

const fixtureNames = readdirSync(fixturesDirectory).filter((name) => !name.endsWith('.tree.txt'));

const parserOptionsByFixture: Readonly<Record<string, ParserOptions>> = {
  'custom-tag-raw-content.html': {
    rawContentTags: ['markdown'] 
  },
};

const fixtureNamesABrowserCanRead = fixtureNames.filter((name) => !(name in parserOptionsByFixture));

function readFixture(name: string): string {
  return readFileSync(new URL(name, fixturesDirectory), 'utf8');
}

function findProblems(code: string): string[] {
  const htmlIssues = compareWithHtmlOracle(code, twigRangesFromOwnLexer(code), parseForESLint(code).ast);
  const issues = [...htmlIssues, ...checkParserOutput(code)];

  return issues.map((issue) => `${issue.check}: ${issue.detail}`);
}

describe('the markup tree of es-html-parser\'s own examples', () => {
  it.each(fixtureNames)('%s has its recorded tree', (name) => {
    const { ast } = parseForESLint(readFixture(name), parserOptionsByFixture[name]);
    const recordedTree = readFixture(name.replace(/\.html(\.twig)?$/, '.tree.txt'));

    expect(describeMarkupTree(ast.body[0])).toBe(recordedTree);
  });
});

describe('markup that ends early or leaves something out', () => {
  it.each([
    ['the text of a comment that never ends', 'a<!-- b', 'value: CommentContent 5-7 " b"'],
    ['the range of a comment that never ends', 'a<!-- b', 'Comment 1-7'],
    ['a script that never ends', '<script>a', 'ScriptTag 0-9'],
    ['a style sheet that never ends', '<style>a{}', 'StyleTag 0-10'],
    ['a script with nothing after its open tag', '<script/>', 'ScriptTag 0-9'],
    ['a style sheet with nothing after its open tag', '<style/>', 'StyleTag 0-8'],
    ['a < at the end of the file', 'a<', 'Text 0-2 "a<"'],
    ['a quoted value cut off by the end of the file', '<a b="c', 'value: AttributeValue 6-7 "c"'],
    ['an attribute name cut off by the end of the file', '<a href', 'key: AttributeKey 3-7 "href"'],
    ['a lone < just before the end tag of a script', '<script>a <</script>', 'value: ScriptTagContent 8-11 "a <"'],
    ['an attribute with = and no value, which leaves the > to the tag', '<a href=>t</a>', 'openEnd: OpenTagEnd 8-9 ">"'],
    ['an element after a script whose end tag has a space', '<script>a</script ><p>b</p>', 'close: CloseTag 23-27 "</p>"'],
    ['a print straight after a /', '<i /{{ x }}>', 'key: AttributeKey 4-11 "{{ x }}"'],
    ['a print in a doctype', '<!DOCTYPE {{ a }}>', 'value: DoctypeAttributeValue 10-17 "{{ a }}"'],
    ['a print in a quoted doctype value', '<!DOCTYPE "{{ a }}">', 'value: DoctypeAttributeValue 11-18 "{{ a }}"'],
    ['a print that ends a doctype value', '<!DOCTYPE a{{ b }}>', 'value: DoctypeAttributeValue 10-18 "a{{ b }}"'],
    ['a doctype with nothing in it', '<!DOCTYPE>a', 'close: DoctypeClose 9-10 ">"'],
    ['a doctype with a space before its >', '<!DOCTYPE html >a', 'close: DoctypeClose 15-16 ">"'],
    ['the text of a comment that ends in --!>', '<!-- a --!>b', 'value: CommentContent 4-7 " a "'],
    ['the end of a comment that ends in --!>', '<!-- a --!>b', 'close: CommentClose 7-11 "--!>"'],
    ['the dashes at the start of a comment as text', '<!---- h ---->', 'value: CommentContent 4-11 "-- h --"'],
    ['the end of a comment with extra dashes', '<!---- h ---->', 'close: CommentClose 11-14 "-->"'],
    ['the content of a textarea that never ends', '<textarea>abc', 'RawContent 10-13 "abc"'],
    ['an element after a textarea whose content ends in <', '<textarea>a <</textarea><b>c</b>', 'Tag 24-32 <b>'],
    ['the / of a script end tag inside that end tag', '<script>a</script/><b>c</b>', 'close: CloseScriptTag 9-19 "</script/>"'],
  ])('keeps %s', (_, code, line) => {
    const tree = describeMarkupTree(parseForESLint(code).ast.body[0]);

    expect(tree.split('\n').map((treeLine) => treeLine.trim())).toContain(line);
  });
});

describe('the tokens and comments of a template', () => {
  const { ast } = parseForESLint('<a b="{{ c }}"><!-- d --></a><script>e</script>');

  it('lists every token but those of comments', () => {
    const tokens = ast.tokens.map((token) => {
      const { type, range, value, name, parts } = token as {
        type: string;
        range: [number, number];
        value: string;
        name?: string;
        parts?: {
          type: string;
          range: [number, number];
          value: string 
        }[] 
      };

      return {
        type,
        range,
        value,
        name,
        parts: parts?.map((part) => [part.type, part.range, part.value]) 
      };
    });

    expect(tokens).toEqual([
      {
        type: 'OpenTagStart',
        range: [0, 2],
        value: '<a',
        name: 'a' 
      },
      {
        type: 'AttributeKey',
        range: [3, 4],
        value: 'b',
        parts: [] 
      },
      {
        type: 'AttributeAssignment',
        range: [4, 5],
        value: '=' 
      },
      {
        type: 'AttributeValueWrapperStart',
        range: [5, 6],
        value: '"' 
      },
      {
        type: 'AttributeValue',
        range: [6, 13],
        value: '{{ c }}',
        parts: [['Template', [6, 13], '{{ c }}']] 
      },
      {
        type: 'AttributeValueWrapperEnd',
        range: [13, 14],
        value: '"' 
      },
      {
        type: 'OpenTagEnd',
        range: [14, 15],
        value: '>' 
      },
      {
        type: 'CloseTag',
        range: [25, 29],
        value: '</a>',
        name: 'a' 
      },
      {
        type: 'OpenScriptTagStart',
        range: [29, 36],
        value: '<script',
        name: 'script' 
      },
      {
        type: 'OpenScriptTagEnd',
        range: [36, 37],
        value: '>' 
      },
      {
        type: 'ScriptTagContent',
        range: [37, 38],
        value: 'e',
        parts: [] 
      },
      {
        type: 'CloseScriptTag',
        range: [38, 47],
        value: '</script>',
        name: 'script' 
      },
    ]);
  });

  it('lists the text of an HTML comment as a comment', () => {
    expect(ast.comments).toMatchObject([{
      type: 'CommentContent',
      range: [19, 22],
      value: ' d ' 
    }]);
  });
});

describe('markup compared with parse5, which reads HTML as a browser does', () => {
  it.each(fixtureNamesABrowserCanRead)('reads %s as parse5 does', (name) => {
    expect(findProblems(readFixture(name))).toEqual([]);
  });

  it('reads 2,000 random nested templates as parse5 does', () => {
    const random = createRandom(11);

    const templates = Array.from({
      length: 2_000 
    }, () => buildNestedMarkup(random));

    const misreadTemplates = templates.flatMap((template) => {
      const problems = findProblems(template);

      return problems.length > 0 ? [{
        template,
        problems 
      }] : [];
    });

    expect(misreadTemplates.slice(0, 3)).toEqual([]);
  }, 30_000);
});
