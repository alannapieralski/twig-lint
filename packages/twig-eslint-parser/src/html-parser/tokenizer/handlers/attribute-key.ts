import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  isCharacterThatBreaksAnAttribute,
  isWhitespace,
  pushContentAtEndOfInput,
  pushContentToken,
  readAsContent,
  reportCharacterInOpenTag,
  reportError,
  reportEndOfInputInTag,
} from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { Range, TemplateKind, TokenizerState } from '../../types/index.js';

export function parse(chars: CharsBuffer, state: TokenizerState) {
  if (isKeyBreak(chars)) {
    return parseKeyEnd(state);
  }

  if (isCharacterThatBreaksAnAttribute(chars.value())) {
    reportCharacterInOpenTag(state, 'unexpected-character-in-attribute-name', state.sourceCode.index());
  }

  readAsContent(state);
}

export function parseTemplate(kind: TemplateKind, state: TokenizerState) {
  if (kind === 'print') {
    return readAsContent(state);
  }

  parseKeyEnd(state);
}

function isKeyBreak(chars: CharsBuffer): boolean {
  const value = chars.value();

  return value === '=' || value === '/' || value === '>' || isWhitespace(value);
}

function checkForRepeatedName(state: TokenizerState, name: string, range: Range) {
  const nameRanges = state.contextParams[TokenizerContextTypes.Attributes]?.attributeNameRanges;
  const firstRange = nameRanges?.get(name);

  if (firstRange) {
    reportError(state, {
      code: 'duplicate-attribute',
      tagStart: state.tagStart,
      range,
      firstRange 
    });

    return;
  }

  nameRanges?.set(name, range);
}

function parseKeyEnd(state: TokenizerState) {
  const keyRange = pushContentToken(state, TokenTypes.AttributeKey);

  if (!state.accumulatedContent.hasTemplate()) {
    checkForRepeatedName(state, state.accumulatedContent.value().toLowerCase(), keyRange);
  }

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Attributes;
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
  pushContentAtEndOfInput(state, TokenTypes.AttributeKey);
}
