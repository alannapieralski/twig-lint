import { TokenizerContextTypes, TokenTypes } from '../../constants/index.js';
import {
  moveIntoContentExceptLast,
  pushContentAtEndOfInput,
  pushContentToken,
  readAsContent,
  reportError,
} from '../../utils/index.js';
import type { CharsBuffer } from '../chars-buffer.js';
import type { CommentEnd, Range, TokenizerState } from '../../types/index.js';

type DeclarationEnd = Exclude<CommentEnd, '-->'>;

const PHP_START = /^<\?(?:php(?:\s|$)|=)/i;

const COMMENT_ENDS: ReadonlySet<string> = new Set(['-->', '--!>']);
const PENDING_BANG_END = '--!';
const PENDING_DASHES = /^-+$/;

const PENDING_DECLARATION_ENDS: Partial<Record<DeclarationEnd, RegExp>> = {
  ']]>': /^\]+$/,
  '?>': /^\?+$/,
};

const ABRUPT_EMPTY_COMMENT_END: ReadonlySet<string> = new Set(['>', '->']);

export function parse(chars: CharsBuffer, state: TokenizerState) {
  const end = state.contextParams[TokenizerContextTypes.CommentContent]?.end ?? '-->';

  if (end === '-->') {
    return parseCommentContent(chars, state);
  }

  parseDeclarationContent(chars, state, end);
}

function parseDeclarationContent(chars: CharsBuffer, state: TokenizerState, end: DeclarationEnd) {
  const value = chars.value();

  if (value === end) {
    return parseCommentClose(state, end.length);
  }

  if (PENDING_DECLARATION_ENDS[end]?.test(value)) {
    return keepPending(state, end.length - 1);
  }

  readAsContent(state);
}

/** Reads on while the closing characters may still follow, keeping only as many as the end needs. */
function keepPending(state: TokenizerState, keptLength: number) {
  moveIntoContentExceptLast(state, keptLength);
  state.sourceCode.next();
}

function parseCommentContent(chars: CharsBuffer, state: TokenizerState) {
  const value = chars.value();
  const isAtCommentStart = !state.accumulatedContent.first();

  if (COMMENT_ENDS.has(value) || (isAtCommentStart && ABRUPT_EMPTY_COMMENT_END.has(value))) {
    return parseCommentClose(state, value.length);
  }

  if (PENDING_DASHES.test(value)) {
    return keepPending(state, '--'.length);
  }

  if (value === PENDING_BANG_END) {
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

function isPhp([start]: Range, state: TokenizerState): boolean {
  return PHP_START.test(state.sourceCode.source.slice(start));
}

export function handleContentEnd(state: TokenizerState) {
  const comment = state.contextParams[TokenizerContextTypes.CommentContent];

  if (comment && !isPhp(comment.openRange, state)) {
    reportError(state, {
      code: 'eof-in-comment',
      end: comment.end,
      range: comment.openRange 
    });
  }

  pushContentAtEndOfInput(state, TokenTypes.CommentContent);
}
