import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import { pushContentAtEndOfInput, pushContentToken, readAsContent, reportEndOfInputInTag } from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { Range, TokenizerState } from '../../types/index.js';

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const wrapperChar =
    state.contextParams[TokenizerContextTypes.AttributeValueWrapped]?.wrapper;

  if (chars.value() === wrapperChar) {
    return parseWrapper(state);
  }

  readAsContent(state);
}

function parseWrapper(state: TokenizerState) {
  const [, valueEnd] = pushContentToken(state, TokenTypes.AttributeValue);
  const range: Range = [valueEnd, valueEnd + 1];

  state.tokens.push({
    type: TokenTypes.AttributeValueWrapperEnd,
    value: state.decisionBuffer.value(),
    range,
    loc: state.sourceCode.getLocationOf(range),
  });

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Attributes;
  state.sourceCode.next();

  state.contextParams[TokenizerContextTypes.AttributeValueWrapped] = undefined;
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
  pushContentAtEndOfInput(state, TokenTypes.AttributeValue);
}
