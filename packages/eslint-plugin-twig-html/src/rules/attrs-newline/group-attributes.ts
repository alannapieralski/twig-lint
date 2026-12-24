import { depthChangeWithin } from 'twig-eslint-parser';
import type { TwigBlockSummary } from 'twig-eslint-parser';
import type { Range } from '../../shared/range.js';
import type { TagNode } from '../../shared/tag-node.js';

const CLOSING_QUOTES: ReadonlySet<string | undefined> = new Set(['"', "'"]);

export function groupAttributes(
  tag: TagNode,
  attributes: TagNode['attributes'],
  blocks: readonly TwigBlockSummary[],
  text: string,
): Range[] {
  const groups: Range[] = [];
  let groupStart: number | undefined;
  const tagStartBeforeAttributes: Range = [tag.openStart.range[0], attributes[0]?.range[0] ?? tag.openStart.range[1]];
  let depth = depthChangeWithin(tagStartBeforeAttributes, blocks);

  for (const [index, attribute] of attributes.entries()) {
    groupStart ??= attribute.range[0];
    depth += depthChangeWithin(attribute.range, blocks);

    const end = attribute.range[1];
    const isJoinedToNext = attributes[index + 1]?.range[0] === end && !CLOSING_QUOTES.has(text[end - 1]);

    if (depth <= 0 && !isJoinedToNext) {
      groups.push([groupStart, attribute.range[1]]);
      groupStart = undefined;
      depth = 0;
    }
  }

  const lastAttribute = attributes.at(-1);

  if (groupStart !== undefined && lastAttribute) {
    groups.push([groupStart, lastAttribute.range[1]]);
  }

  return groups;
}
