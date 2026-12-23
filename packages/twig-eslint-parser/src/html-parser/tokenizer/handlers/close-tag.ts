import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import { calculateTokenPosition, isTemplateName, readTagName, reportEndOfInputInTag } from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { AnyToken, TokenizerState } from '../../types/index.js';

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const value = chars.value();

  if (value === '>') {
    return parseClosingCornerBrace(state);
  }

  state.accumulatedContent.concatBuffer(state.decisionBuffer);
  state.decisionBuffer.clear();
  state.sourceCode.next();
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
  } as AnyToken);

  state.contextParams[TokenizerContextTypes.CloseTag] = undefined;

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Data;
  state.sourceCode.next();
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
}
