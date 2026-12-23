import { blockRangeOf } from './blocks.js';
import type { Range } from '../range.js';
import type { SourceLocation, SourcePosition } from '../source-text.js';
import type { TwigBlock } from './blocks.js';

export type TwigComment = {
  readonly type: 'Block';
  readonly range: Range;
  readonly loc: SourceLocation;
  readonly value: string 
};

const DELIMITERS_AND_TRIM_MARKS = /^\{#[-~]?|[-~]?#\}$/g;
const DISABLE_DIRECTIVE = /^\s*eslint-(?:disable(?:-next-line|-line)?|enable)(?![\w-])/;

type SourceToken = {
  readonly range: Range;
  readonly loc: SourceLocation;
  readonly value: string 
};

export function findTwigDirectiveComments(
  text: string,
  blocks: readonly TwigBlock[],
  locate: (offset: number) => SourcePosition,
): TwigComment[] {
  const comments = blocks.filter((block) => block.kind === 'comment').map((block): TwigComment => {
    const range = blockRangeOf(block);
    const value = text.slice(...range).replace(DELIMITERS_AND_TRIM_MARKS, '');

    return {
      type: 'Block',
      range,
      loc: {
        start: locate(range[0]),
        end: locate(range[1]) 
      },
      value 
    };
  });

  return comments.filter((comment) => DISABLE_DIRECTIVE.test(comment.value));
}

function sliceToken(token: SourceToken, range: Range, locate: (offset: number) => SourcePosition): SourceToken {
  const value = token.value.slice(range[0] - token.range[0], range[1] - token.range[0]);

  return {
    ...token,
    value,
    range,
    loc: {
      start: locate(range[0]),
      end: locate(range[1]) 
    } 
  };
}

/**
 * Splits the tokens that hold a comment, because ESLint never ends on a comment and a token that start at the same
 * offset.
 *
 * @param tokens - The markup tokens, in source order.
 * @param comments - The Twig comments, in source order.
 * @param locate - Turns a source offset into a line and column.
 * @returns The tokens without the text of the comments.
 */
export function cutCommentsOutOfTokens(
  tokens: readonly SourceToken[],
  comments: readonly TwigComment[],
  locate: (offset: number) => SourcePosition,
): SourceToken[] {
  let firstAhead = 0;

  return tokens.flatMap((token) => {
    const [start, end] = token.range;

    while ((comments[firstAhead]?.range[1] ?? Infinity) <= start) {
      firstAhead += 1;
    }

    if ((comments[firstAhead]?.range[0] ?? Infinity) >= end) {
      return [token];
    }

    const gaps: Range[] = [];
    let gapStart = start;

    for (let index = firstAhead; (comments[index]?.range[0] ?? Infinity) < end; index += 1) {
      const [commentStart, commentEnd] = (comments[index] as TwigComment).range;

      gaps.push([gapStart, commentStart]);
      gapStart = commentEnd;
    }

    gaps.push([gapStart, end]);

    return gaps.filter(([from, to]) => from < to).map((gap) => sliceToken(token, gap, locate));
  });
}
