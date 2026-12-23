import { TokenizerContextTypes } from '../constants/index.js';
import { readAsContent } from '../utils/index.js';
import {
  attributeKey,
  attributeValueBare,
  attributes,
  closeTag,
  commentContent,
  data,
  doctypeAttributeBare,
  doctypeAttributes,
  doctypeClose,
  doctypeOpen,
  openTagEnd,
  openTagStart,
  doctypeAttributeWrapped,
  attributeValue,
  attributeValueWrapped,
  rawText,
} from './handlers/index.js';
import { SourceCode } from './source-code.js';
import { CharsBuffer } from './chars-buffer.js';
import type { AnyToken, ParseError, ParseOptions, TokenizerState, TokenizeHandler } from '../types/index.js';

const CONTEXT_HANDLERS: Record<TokenizerContextTypes, TokenizeHandler> = {
  [TokenizerContextTypes.Data]: data,
  [TokenizerContextTypes.OpenTagStart]: openTagStart,
  [TokenizerContextTypes.CloseTag]: closeTag,
  [TokenizerContextTypes.Attributes]: attributes,
  [TokenizerContextTypes.OpenTagEnd]: openTagEnd,
  [TokenizerContextTypes.AttributeKey]: attributeKey,
  [TokenizerContextTypes.AttributeValue]: attributeValue,
  [TokenizerContextTypes.AttributeValueBare]: attributeValueBare,
  [TokenizerContextTypes.AttributeValueWrapped]: attributeValueWrapped,
  [TokenizerContextTypes.RawText]: rawText,
  [TokenizerContextTypes.DoctypeOpen]: doctypeOpen,
  [TokenizerContextTypes.DoctypeClose]: doctypeClose,
  [TokenizerContextTypes.DoctypeAttributes]: doctypeAttributes,
  [TokenizerContextTypes.DoctypeAttributeWrapped]: doctypeAttributeWrapped,
  [TokenizerContextTypes.DoctypeAttributeBare]: doctypeAttributeBare,
  [TokenizerContextTypes.CommentContent]: commentContent,
};

function tokenizeChars(state: TokenizerState): void {
  for (let current = state.sourceCode.current(); current; current = state.sourceCode.current()) {
    const handler = CONTEXT_HANDLERS[state.currentContext];

    state.decisionBuffer.concat(current);

    if (!current.template) {
      handler.parse(state.decisionBuffer, state);
    } else if (handler.parseTemplate) {
      handler.parseTemplate(current.template.kind, state);
    } else {
      readAsContent(state);
    }
  }

  CONTEXT_HANDLERS[state.currentContext].handleContentEnd?.(state);
}

export function tokenize(
  source: string,
  { templateInfos, rawContentTags }: Pick<ParseOptions, 'templateInfos' | 'rawContentTags'>
): {
  tokens: AnyToken[];
  errors: ParseError[] 
} {
  const state: TokenizerState = {
    currentContext: TokenizerContextTypes.Data,
    contextParams: {},
    decisionBuffer: new CharsBuffer(),
    accumulatedContent: new CharsBuffer(),
    rawContentTags,
    sourceCode: new SourceCode(source, templateInfos),
    tagStart: 0,
    errors: [],
    tokens: [],
  };

  tokenizeChars(state);

  return {
    tokens: state.tokens,
    errors: state.errors 
  };
}
