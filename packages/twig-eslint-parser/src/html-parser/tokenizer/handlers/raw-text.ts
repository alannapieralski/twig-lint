import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  moveIntoContentExceptLast,
  pushContentAtEndOfInput,
  pushContentToken,
  readAsContent,
  startOfDecisionBuffer,
} from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { Range, TokenizerState } from '../../types/index.js';

const END_TAG_NAME_END = /[\t\n\f\r />]/;

function endTagOf(state: TokenizerState): string {
  return `</${state.contextParams[TokenizerContextTypes.RawText]?.tagName ?? ''}`;
}

function isCompleteEndTagName(value: string, endTag: string): boolean {
  const isOneCharacterLonger = value.length === endTag.length + 1;

  return isOneCharacterLonger && value.slice(0, -1).toLowerCase() === endTag && END_TAG_NAME_END.test(value.slice(-1));
}

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const value = chars.value();
  const endTag = endTagOf(state);

  if (endTag.startsWith(value.toLowerCase())) {
    state.sourceCode.next();

    return;
  }

  if (isCompleteEndTagName(value, endTag)) {
    return parseEndTag(state);
  }

  if (value.length > 1 && value.endsWith('<')) {
    return keepLastOpeningCornerBrace(state);
  }

  readAsContent(state);
}

function keepLastOpeningCornerBrace(state: TokenizerState) {
  moveIntoContentExceptLast(state, 1);
  state.sourceCode.next();
}

function parseEndTag(state: TokenizerState) {
  const params = state.contextParams[TokenizerContextTypes.RawText];

  if (params && state.accumulatedContent.length() !== 0) {
    pushContentToken(state, params.contentType);
  }

  state.contextParams[TokenizerContextTypes.RawText] = undefined;

  if (state.decisionBuffer.value().endsWith('>')) {
    const range: Range = [startOfDecisionBuffer(state), state.sourceCode.index() + 1];

    state.tokens.push({
      type: params?.closeType ?? TokenTypes.CloseTag,
      name: params?.tagName ?? '',
      value: state.decisionBuffer.value(),
      range,
      loc: state.sourceCode.getLocationOf(range),
    });

    state.accumulatedContent.clear();
    state.decisionBuffer.clear();
    state.currentContext = TokenizerContextTypes.Data;
    state.sourceCode.next();

    return;
  }

  state.accumulatedContent.replace(state.decisionBuffer);
  state.decisionBuffer.clear();

  state.contextParams[TokenizerContextTypes.CloseTag] = {
    closeType: params?.closeType ?? TokenTypes.CloseTag 
  };

  state.currentContext = TokenizerContextTypes.CloseTag;
  state.sourceCode.next();
}

export function handleContentEnd(state: TokenizerState) {
  const params = state.contextParams[TokenizerContextTypes.RawText];

  if (params) {
    pushContentAtEndOfInput(state, params.contentType);
  }
}
