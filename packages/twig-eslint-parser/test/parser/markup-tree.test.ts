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
    rawContentTags: ['custom-tag'] 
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
  it.each(fixtureNames)('%s has the tree es-html-parser records for it', (name) => {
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
  ])('keeps %s', (_, code, line) => {
    const tree = describeMarkupTree(parseForESLint(code).ast.body[0]);

    expect(tree.split('\n').map((treeLine) => treeLine.trim())).toContain(line);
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
