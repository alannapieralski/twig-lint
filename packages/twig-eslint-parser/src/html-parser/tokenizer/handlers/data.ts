import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  pushContentAtEndOfInput,
  pushContentToken,
  readAsContent,
  reportEndOfInputInTag,
  startOfDecisionBuffer,
} from '../../utils/index.js';
import type { CommentEnd, Range, TemplateKind, TokenizerState } from '../../types/index.js';
import type { CharsBuffer } from '../chars-buffer.js';

type MarkupStartContext =
  | TokenizerContextTypes.OpenTagStart
  | TokenizerContextTypes.CloseTag
  | TokenizerContextTypes.DoctypeOpen;

const COMMENT_ENDS: ReadonlyMap<string, CommentEnd> = new Map([['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>']]);
const DOCTYPE_START = '<!DOCTYPE';
const OPEN_TAG_START_PATTERN = /^<[a-zA-Z]/;

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const value = chars.value();

  if (OPEN_TAG_START_PATTERN.test(value)) {
    return startMarkup(state, TokenizerContextTypes.OpenTagStart);
  }

  if (value === '</') {
    return startMarkup(state, TokenizerContextTypes.CloseTag);
  }

  const commentEnd = COMMENT_ENDS.get(value);

  if (commentEnd) {
    return parseCommentOpen(state, commentEnd);
  }

  if (value.toUpperCase() === DOCTYPE_START) {
    return startMarkup(state, TokenizerContextTypes.DoctypeOpen);
  }

  if (value === '<!' && !isAtKnownDeclaration(state)) {
    return parseCommentOpen(state, '>');
  }

  if (value === '<' || value.startsWith('<!')) {
    state.sourceCode.next();

    return;
  }

  readAsContent(state);
}

export function parseTemplate(kind: TemplateKind, state: TokenizerState) {
  if (kind === 'print' && isAfterLoneOpeningCornerBrace(state.decisionBuffer)) {
    return startMarkup(state, TokenizerContextTypes.OpenTagStart);
  }

  readAsContent(state);
}

function isAfterLoneOpeningCornerBrace(chars: CharsBuffer): boolean {
  const [first, ...rest] = chars.getParts();

  return rest.length === 1 && first?.value === '<';
}

export function handleContentEnd(state: TokenizerState) {
  if (state.decisionBuffer.value().startsWith('<')) {
    state.tagStart = startOfDecisionBuffer(state);
    reportEndOfInputInTag(state);
  }

  pushContentAtEndOfInput(state, TokenTypes.Text);
}

function pushTextBeforeMarkup(state: TokenizerState) {
  if (state.accumulatedContent.length() !== 0) {
    pushContentToken(state, TokenTypes.Text);
  }
}

function startMarkup(state: TokenizerState, context: MarkupStartContext) {
  state.tagStart = startOfDecisionBuffer(state);
  pushTextBeforeMarkup(state);
  state.accumulatedContent.replace(state.decisionBuffer);
  state.decisionBuffer.clear();
  state.currentContext = context;
  state.sourceCode.next();
}

function isAtKnownDeclaration(state: TokenizerState): boolean {
  const start = startOfDecisionBuffer(state);
  const upcoming = state.sourceCode.source.slice(start, start + DOCTYPE_START.length);

  return upcoming.startsWith('<!--') || upcoming === '<![CDATA[' || upcoming.toUpperCase() === DOCTYPE_START;
}

function parseCommentOpen(state: TokenizerState, end: CommentEnd) {
  pushTextBeforeMarkup(state);

  const range: Range = [startOfDecisionBuffer(state), state.sourceCode.index() + 1];

  state.tokens.push({
    type: TokenTypes.CommentOpen,
    value: state.decisionBuffer.value(),
    range,
    loc: state.sourceCode.getLocationOf(range),
  });

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.CommentContent;

  state.contextParams[TokenizerContextTypes.CommentContent] = {
    openRange: range,
    end 
  };

  state.sourceCode.next();
}
