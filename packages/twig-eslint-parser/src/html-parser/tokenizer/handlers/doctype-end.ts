import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import { calculateTokenPosition } from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { TokenizerState } from '../../types/index.js';

/** Reads the ">" that the state before this one stopped at. */
export function parse(_chars: CharsBuffer, state: TokenizerState) {
  const position = calculateTokenPosition(state, {
    keepBuffer: true 
  });

  state.tokens.push({
    type: TokenTypes.DoctypeClose,
    value: state.decisionBuffer.value(),
    range: position.range,
    loc: position.loc,
  });

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Data;
  state.sourceCode.next();
}
