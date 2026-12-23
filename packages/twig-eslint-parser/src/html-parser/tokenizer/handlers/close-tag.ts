import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  calculateTokenPosition,
  isTemplateName,
  readAsContent,
  readTagName,
  reportEndOfInputInTag,
} from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { TokenizerState } from '../../types/index.js';

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const value = chars.value();

  if (value === '>') {
    return parseClosingCornerBrace(state);
  }

  readAsContent(state);
}

function parseClosingCornerBrace(state: TokenizerState) {
  const position = calculateTokenPosition(state, {
    keepBuffer: true 
  });

  const name = readTagName(state.accumulatedContent, '</');

  state.tokens.push({
    type: state.contextParams[TokenizerContextTypes.CloseTag]?.closeType ?? TokenTypes.CloseTag,
    name,
    ...(isTemplateName(state.accumulatedContent, name) && {
      isNameTemplate: true 
    }),
    value: state.accumulatedContent.value() + state.decisionBuffer.value(),
    range: position.range,
    loc: position.loc,
  });

  state.contextParams[TokenizerContextTypes.CloseTag] = undefined;

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Data;
  state.sourceCode.next();
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
}
