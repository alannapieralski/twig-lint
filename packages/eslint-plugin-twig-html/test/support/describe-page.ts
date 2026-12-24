import { parse } from 'parse5';
import type { DefaultTreeAdapterTypes } from 'parse5';

const TWIG_COMMENT = /\{#[\s\S]*?#\}/g;
const TWIG_TAG = /\{%[\s\S]*?%\}/g;
const TWIG_PRINT = /\{\{[\s\S]*?\}\}/g;
const HTML_WHITESPACE = /[ \t\n\r\f]+/g;

function describeNode(node: DefaultTreeAdapterTypes.Node): string {
  if ('value' in node) {
    return node.value.replace(HTML_WHITESPACE, ' ').trim();
  }

  if ('data' in node) {
    return `<!--${node.data.replace(HTML_WHITESPACE, ' ')}-->`;
  }

  const attributes = 'attrs' in node ? node.attrs.map(({ name, value }) => `${name}=${JSON.stringify(value)}`) : [];
  const childNodes = 'childNodes' in node ? node.childNodes : [];
  const children = childNodes.map(describeNode).filter(Boolean);

  return `${[node.nodeName, ...attributes].join(' ')}(${children.join('|')})`;
}

/**
 * Describes the page a browser builds from a template, so that two versions of it can be compared.
 *
 * @param code - The template.
 * @param printedByTags - What each Twig tag prints.
 * @returns The elements, attributes, comments and text, with each run of whitespace as one space.
 */
export function describePage(code: string, printedByTags: '' | ' '): string {
  const html = code.replace(TWIG_COMMENT, '').replace(TWIG_TAG, printedByTags)
    .replace(TWIG_PRINT, 'x');

  return describeNode(parse(html));
}
