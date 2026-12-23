import type { SourceCode } from 'eslint';
import type { TagNode } from '../../shared/tag-node.js';

type EslintNode = Parameters<SourceCode['getAncestors']>[0];

const WHITESPACE_KEEPING_CLASS = /(?<![\w-])whitespace-(?:pre(?:-line|-wrap)?|break-spaces)(?![\w-])/;

function writesWhitespaceKeepingClass(node: Partial<TagNode>, text: string): boolean {
  if (!node.openStart || !node.openEnd) {
    return false;
  }

  const openTag = text.slice(node.openStart.range[0], node.openEnd.range[1]);

  return WHITESPACE_KEEPING_CLASS.test(openTag);
}

export function isInsideWhitespaceKeepingElement(tag: TagNode, sourceCode: SourceCode): boolean {
  const ancestors = sourceCode.getAncestors(tag as unknown as EslintNode) as unknown as Partial<TagNode>[];

  return [...ancestors, tag].some((node) => writesWhitespaceKeepingClass(node, sourceCode.text));
}
