import { isOpenTagUnreadable } from '../../shared/unreadable-open-tags.js';
import { describeSeparators } from './describe-separators.js';
import { groupAttributes } from './group-attributes.js';
import type { Problem } from '../../shared/problem.js';
import type { Range } from '../../shared/range.js';
import type { TagNode } from '../../shared/tag-node.js';
import type { CloseStyle, Options } from './options.js';
import type { TagSource } from '../../shared/tag-source.js';
import type { AttributeSeparator } from './types.js';

const WHITESPACE_ONLY = /^\s*$/;
const IGNORED_INDENTATION = /^[ \t]*$/;
const CLOSING_QUOTES: ReadonlySet<string | undefined> = new Set(['"', "'"]);

function isSeparatorCorrect(separatorText: string, separator: AttributeSeparator, lineBreak: string): boolean {
  if (!separator.isLineBreak) {
    return separatorText === separator.expected;
  }

  return separatorText.startsWith(lineBreak) && IGNORED_INDENTATION.test(separatorText.slice(lineBreak.length));
}

function messageIdForSeparator(separator: AttributeSeparator, closeStyle: CloseStyle): string {
  if (!separator.isClosing) {
    return 'attributeLine';
  }

  return closeStyle === 'newline' ? 'closeOnOwnLine' : 'closeAfterLastAttribute';
}

function findReportedEnd(separator: AttributeSeparator, tag: TagNode, groups: readonly Range[]): number {
  if (separator.isClosing) {
    return tag.openEnd.range[1];
  }

  const groupAfterSeparator = groups.find(([start]) => start === separator.range[1]);

  return groupAfterSeparator?.[1] ?? separator.range[1];
}

/** Tells whether two attributes touch where Twig can print them as one, as in `data-a{% if b %}-c{% endif %}`. */
function joinsAttributes({ range: [start, end], isClosing }: AttributeSeparator, text: string): boolean {
  const isEmpty = start === end;

  return isEmpty && !isClosing && !CLOSING_QUOTES.has(text[start - 1]);
}

export function findAttributeProblems(tag: TagNode, source: TagSource, options: Required<Options>): Problem[] {
  const { text, lineBreak, blocks, attributesOf, isIgnored, unreadableTagStarts } = source;
  const attributes = attributesOf(tag);
  const groups = groupAttributes(tag, attributes, blocks);

  if (groups.length <= options.ifAttrsMoreThan || isIgnored(tag)) {
    return [];
  }

  const separators = describeSeparators(tag, groups, text, lineBreak, options.closeStyle);

  const wrongSeparators = separators.filter((separator) => {
    const writtenSeparator = text.slice(...separator.range);

    return !isSeparatorCorrect(writtenSeparator, separator, lineBreak);
  });

  const firstWrongSeparator = wrongSeparators[0];

  if (!firstWrongSeparator) {
    return [];
  }

  const areAllSeparatorsWhitespace = separators.every((separator) => {
    const writtenSeparator = text.slice(...separator.range);

    return WHITESPACE_ONLY.test(writtenSeparator);
  });

  const isAnyAttributeJoined = separators.some((separator) => joinsAttributes(separator, text));
  const isReadable = !isOpenTagUnreadable(tag, unreadableTagStarts);
  const isFixable = areAllSeparatorsWhitespace && !isAnyAttributeJoined && isReadable;

  return [{
    range: [firstWrongSeparator.range[1], findReportedEnd(firstWrongSeparator, tag, groups)],
    messageId: messageIdForSeparator(firstWrongSeparator, options.closeStyle),
    data: {
      close: tag.openEnd.value 
    },
    ...(isFixable && {
      edits: wrongSeparators.map((separator) => ({
        range: separator.range,
        text: separator.expected 
      })) 
    }),
  }];
}
