import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import { isWhitespace, reportEndOfInputInTag } from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { Range, TemplateKind, TokenizerState } from '../../types/index.js';

export function parse(chars: CharsBuffer, state: TokenizerState) {
  if (chars.value() === '"' || chars.value() === "'") {
    return parseWrapper(state);
  }

  if (chars.value() === '>') {
    return parseClosingCornerBrace(state);
  }

  if (!isWhitespace(chars.value())) {
    return parseBare(state);
  }

  state.decisionBuffer.clear();
  state.sourceCode.next();
}

export function parseTemplate(_kind: TemplateKind, state: TokenizerState) {
  parse(state.decisionBuffer, state);
}

function parseWrapper(state: TokenizerState) {
  const wrapper = state.decisionBuffer.value();

  const range: Range = [
    state.sourceCode.index(),
    state.sourceCode.index() + wrapper.length,
  ];

  state.tokens.push({
    type: TokenTypes.DoctypeAttributeWrapperStart,
    value: wrapper,
    range,
    loc: state.sourceCode.getLocationOf(range),
  });

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.DoctypeAttributeWrapped;

  state.contextParams[TokenizerContextTypes.DoctypeAttributeWrapped] = {
    wrapper: wrapper,
  };

  state.sourceCode.next();
}

function parseBare(state: TokenizerState) {
  state.accumulatedContent.replace(state.decisionBuffer);
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.DoctypeAttributeBare;
  state.sourceCode.next();
}

function parseClosingCornerBrace(state: TokenizerState) {
  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.DoctypeClose;
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
}
