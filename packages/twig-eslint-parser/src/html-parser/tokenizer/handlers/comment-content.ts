import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  moveIntoContentExceptLast,
  pushContentAtEndOfInput,
  pushContentToken,
  readAsContent,
  reportError,
} from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { Range, TokenizerState } from '../../types/index.js';

const PENDING_COMMENT_END = /^(?:-+|--+!)$/;
const COMMENT_END = /^--+!?>$/;
const ABRUPT_EMPTY_COMMENT_END: ReadonlySet<string> = new Set(['>', '->']);

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const value = chars.value();
  const isAtCommentStart = !state.accumulatedContent.first();

  if (isAtCommentStart && ABRUPT_EMPTY_COMMENT_END.has(value)) {
    return parseCommentClose(state, value.length);
  }

  if (COMMENT_END.test(value)) {
    const closeLength = value.endsWith('!>') ? '--!>'.length : '-->'.length;

    moveIntoContentExceptLast(state, closeLength);

    return parseCommentClose(state, closeLength);
  }

  if (PENDING_COMMENT_END.test(value)) {
    state.sourceCode.next();

    return;
  }

  readAsContent(state);
}

function parseCommentClose(state: TokenizerState, closeLength: number) {
  const [, contentEnd] = pushContentToken(state, TokenTypes.CommentContent);
  const closeRange: Range = [contentEnd, contentEnd + closeLength];

  state.tokens.push({
    type: TokenTypes.CommentClose,
    value: state.decisionBuffer.value(),
    range: closeRange,
    loc: state.sourceCode.getLocationOf(closeRange),
  });

  state.accumulatedContent.clear();
  state.decisionBuffer.clear();
  state.currentContext = TokenizerContextTypes.Data;
  state.contextParams[TokenizerContextTypes.CommentContent] = undefined;
  state.sourceCode.next();
}

export function handleContentEnd(state: TokenizerState) {
  const openRange = state.contextParams[TokenizerContextTypes.CommentContent]?.openRange;

  if (openRange) {
    reportError(state, {
      code: 'eof-in-comment',
      range: openRange 
    });
  }

  pushContentAtEndOfInput(state, TokenTypes.CommentContent);
}
