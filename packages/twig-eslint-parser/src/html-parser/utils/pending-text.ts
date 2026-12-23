import { Chars } from '../tokenizer/chars.js';
import type { TokenizerState } from '../types/index.js';

/** Adds the decision buffer to the content of the token being read, and moves on to the next character. */
export function readAsContent(state: TokenizerState): void {
  state.accumulatedContent.concatBuffer(state.decisionBuffer);
  state.decisionBuffer.clear();
  state.sourceCode.next();
}

export function startOfDecisionBuffer(state: TokenizerState): number {
  return state.sourceCode.index() - (state.decisionBuffer.length() - 1);
}

/**
 * Moves the pending HTML text in the decision buffer into the content, except its last characters.
 *
 * @param state - The tokenizer state, whose decision buffer holds one run of HTML text.
 * @param keptLength - How many characters stay in the decision buffer.
 */
export function moveIntoContentExceptLast(state: TokenizerState, keptLength: number): void {
  const pending = state.decisionBuffer.first();

  if (!pending || pending.template || pending.value.length <= keptLength) {
    return;
  }

  const [start, end] = pending.range;
  const splitAt = end - keptLength;

  state.accumulatedContent.concat(new Chars(pending.value.slice(0, -keptLength), [start, splitAt]));
  state.decisionBuffer.clear();
  state.decisionBuffer.concat(new Chars(pending.value.slice(-keptLength), [splitAt, end]));
}
