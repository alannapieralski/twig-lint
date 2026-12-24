import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  isCharacterThatBreaksAnAttribute,
  isWhitespace,
  pushContentAtEndOfInput,
  pushContentToken,
  readAsContent,
  reportCharacterInOpenTag,
  reportEndOfInputInTag,
} from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { TemplateKind, TokenizerState } from '../../types/index.js';

function parseValueEnd(state: TokenizerState) {
  pushContentToken(state, TokenTypes.AttributeValue);
  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Attributes;
  state.contextParams[TokenizerContextTypes.AttributeValueBare] = undefined;
}

export function parseTemplate(kind: TemplateKind, state: TokenizerState) {
  if (kind === 'tag') {
    state.contextParams[TokenizerContextTypes.AttributeValueBare] = {
      isAfterTwigTag: true 
    };
  }

  readAsContent(state);
}

export function parse(chars: CharsBuffer, state: TokenizerState) {
  if (isWhitespace(chars.value()) || chars.value() === '>') {
    return parseValueEnd(state);
  }

  const isAfterTwigTag = state.contextParams[TokenizerContextTypes.AttributeValueBare]?.isAfterTwigTag ?? false;

  if (!isAfterTwigTag && isCharacterThatBreaksAnAttribute(chars.value())) {
    reportCharacterInOpenTag(state, 'unexpected-character-in-unquoted-attribute-value', state.sourceCode.index());
  }

  readAsContent(state);
}

export function handleContentEnd(state: TokenizerState) {
  reportEndOfInputInTag(state);
  pushContentAtEndOfInput(state, TokenTypes.AttributeValue);
}
