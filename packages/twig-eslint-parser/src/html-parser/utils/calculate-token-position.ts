import type { Range, TokenizerState } from '../types/index.js';
import type { SourceLocation } from '../../source-text.js';

/**
 * Finds where the token read so far sits in the source.
 *
 * @param state - The tokenizer state, before its buffers are cleared.
 * @param options - Whether the token ends with the decision buffer (`keepBuffer`) or right before it.
 * @returns The token's range and location.
 */
export function calculateTokenPosition(
  state: TokenizerState,
  { keepBuffer }: {
    keepBuffer: boolean 
  }
): {
  range: Range;
  loc: SourceLocation 
} {
  const readEnd = state.sourceCode.index() + 1;
  const contentEnd = readEnd - state.decisionBuffer.length();
  const contentStart = contentEnd - state.accumulatedContent.length();
  const range: Range = [contentStart, keepBuffer ? readEnd : contentEnd];

  return {
    range,
    loc: state.sourceCode.getLocationOf(range),
  };
}
