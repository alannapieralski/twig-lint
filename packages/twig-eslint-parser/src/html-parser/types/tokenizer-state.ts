import type { TokenizerContextTypes, TokenTypes } from '../constants/index.js';
import type { CharsBuffer } from '../tokenizer/chars-buffer.js';
import type { SourceCode } from '../tokenizer/source-code.js';
import type { TemplateKind } from './template.js';
import type { CommentEnd, ParseError } from './parse-error.js';
import type { Range } from './range.js';
import type { AnyToken } from './token.js';

type ContextParams = {
  [TokenizerContextTypes.AttributeValueWrapped]?: {
    wrapper: string;
  } | undefined;
  [TokenizerContextTypes.Attributes]?: {
    tagName: string;
    attributeNameRanges: Map<string, Range>;
    lastStraySolidus?: number;
  } | undefined;
  [TokenizerContextTypes.OpenTagEnd]?: {
    tagName: string;
  } | undefined;
  [TokenizerContextTypes.DoctypeAttributeWrapped]?: {
    wrapper: string;
  } | undefined;
  [TokenizerContextTypes.RawText]?: {
    tagName: string;
    contentType: TokenTypes.ScriptTagContent | TokenTypes.StyleTagContent | TokenTypes.RawContent;
    closeType: TokenTypes.CloseScriptTag | TokenTypes.CloseStyleTag | TokenTypes.CloseTag;
  } | undefined;
  [TokenizerContextTypes.AttributeValueBare]?: {
    isAfterTwigTag: boolean;
  } | undefined;
  [TokenizerContextTypes.CommentContent]?: {
    openRange: Range;
    end: CommentEnd;
  } | undefined;
  [TokenizerContextTypes.CloseTag]?: {
    closeType: TokenTypes.CloseScriptTag | TokenTypes.CloseStyleTag | TokenTypes.CloseTag;
  } | undefined;
};

export type TokenizerState = {
  currentContext: TokenizerContextTypes;
  contextParams: ContextParams;
  /** What was read since the last decision, held back until the current state knows what it is. */
  decisionBuffer: CharsBuffer;
  /** What is already known to belong to the token being read. */
  accumulatedContent: CharsBuffer;
  rawContentTags: readonly string[];
  sourceCode: SourceCode;
  tagStart: number;
  errors: ParseError[];
  tokens: AnyToken[];
};

export interface TokenizeHandler {
  parse(chars: CharsBuffer, state: TokenizerState): void;
  /** Reads one whole Twig block. A state without it takes the block in as content. */
  parseTemplate?(kind: TemplateKind, state: TokenizerState): void;
  /** Runs when the input ends in this state. States that never wait for more input have none. */
  handleContentEnd?(state: TokenizerState): void;
}
