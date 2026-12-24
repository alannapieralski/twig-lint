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

const PENDING_COMMENT_END = /^(?:-+|--+!)$/;
const COMMENT_END = /^--+!?>$/;
const PHP_START = /^<\?(?:php|=)/i;

const DECLARATION_END_PATTERNS: Record<DeclarationEnd, {
  readonly pending?: RegExp;
  readonly complete: RegExp 
}> = {
  ']]>': {
    pending: /^\]+$/,
    complete: /^\]\]+>$/ 
  },
  '?>': {
    pending: /^\?+$/,
    complete: /^\?+>$/ 
  },
  '>': {
    complete: /^>$/ 
  },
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
  const { pending, complete } = DECLARATION_END_PATTERNS[end];

  if (complete.test(value)) {
    moveIntoContentExceptLast(state, end.length);

    return parseCommentClose(state, end.length);
  }

  if (pending?.test(value)) {
    state.sourceCode.next();

    return;
  }

  readAsContent(state);
}

function parseCommentContent(chars: CharsBuffer, state: TokenizerState) {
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
