import { TokenTypes } from '../constants/index.js';
import { calculateTokenPosition } from './calculate-token-position.js';
import type { Chars } from '../tokenizer/chars.js';
import type { AnyToken, PartToken, Range, TemplateToken, Token, TokenizerState } from '../types/index.js';
import type { SourceCode } from '../tokenizer/source-code.js';

export type ContentTokenType =
  | TokenTypes.Text
  | TokenTypes.CommentContent
  | TokenTypes.ScriptTagContent
  | TokenTypes.StyleTagContent
  | TokenTypes.RawContent
  | TokenTypes.AttributeKey
  | TokenTypes.AttributeValue;

function createDelimiterToken<T extends TokenTypes.OpenTemplate | TokenTypes.CloseTemplate>(
  sourceCode: SourceCode,
  type: T,
  range: Range
): Token<T> {
  return {
    type,
    range,
    loc: sourceCode.getLocationOf(range),
    value: sourceCode.source.slice(...range),
  };
}

function createPart<T extends TokenTypes>(
  sourceCode: SourceCode,
  type: T,
  { value, range, template }: Chars
): PartToken<T> | TemplateToken<T> {
  const loc = sourceCode.getLocationOf(range);

  if (!template) {
    return {
      type: TokenTypes.Part,
      range,
      loc,
      value,
      partOf: type 
    };
  }

  return {
    type: TokenTypes.Template,
    range,
    loc,
    value,
    partOf: type,
    open: createDelimiterToken(sourceCode, TokenTypes.OpenTemplate, template.open),
    close: createDelimiterToken(sourceCode, TokenTypes.CloseTemplate, template.close),
  };
}

/**
 * Splits the content read so far into its HTML text and its Twig blocks.
 *
 * @param state - The tokenizer state, before its content is cleared.
 * @param type - The type of the token the parts belong to.
 * @returns One part for each run of text and each Twig block, or none when the content has no Twig.
 */
export function createParts<T extends TokenTypes>(
  { accumulatedContent, sourceCode }: TokenizerState,
  type: T
): (PartToken<T> | TemplateToken<T>)[] {
  if (!accumulatedContent.hasTemplate()) {
    return [];
  }

  return accumulatedContent.getParts().map((chars) => createPart(sourceCode, type, chars));
}

/** Emits the content read so far as one token, without clearing it, and returns the token's range. */
export function pushContentToken(state: TokenizerState, type: ContentTokenType): Range {
  const { range, loc } = calculateTokenPosition(state, {
    keepBuffer: false 
  });

  state.tokens.push({
    type,
    value: state.accumulatedContent.value(),
    range,
    loc,
    parts: createParts(state, type),
  } as AnyToken);

  return range;
}

/**
 * Emits everything read since the last token as one content token, as the HTML tokenizer does at the end of the input.
 *
 * @param state - The tokenizer state at the end of the input.
 * @param type - The type of content the current state reads.
 */
export function pushContentAtEndOfInput(state: TokenizerState, type: ContentTokenType): void {
  state.accumulatedContent.concatBuffer(state.decisionBuffer);
  state.decisionBuffer.clear();

  if (state.accumulatedContent.length() === 0) {
    return;
  }

  pushContentToken(state, type);
  state.accumulatedContent.clear();
}
