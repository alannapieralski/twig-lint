import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import { calculateTokenPosition, isWhitespace, readAsContent, reportEndOfInputInTag } from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { TokenizerState } from '../../types/index.js';

export function parse(chars: CharsBuffer, state: TokenizerState) {
  if (isWhitespace(chars.value()) || chars.value() === '>') {
    return parseAttributeEnd(state);
  }

  readAsContent(state);
}

function parseAttributeEnd(state: TokenizerState) {
  const position = calculateTokenPosition(state, {
    keepBuffer: false 
  });

  state.tokens.push({
    type: TokenTypes.DoctypeAttributeValue,
    value: state.accumulatedContent.value(),
    range: position.range,
    loc: position.loc,
  });

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.DoctypeAttributes;
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
}
