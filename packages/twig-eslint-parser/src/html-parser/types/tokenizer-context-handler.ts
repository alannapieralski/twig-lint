import type { CharsBuffer } from '../tokenizer/chars-buffer.js';
import type { TemplateKind } from './template.js';
import type { TokenizerState } from './tokenizer-state.js';

export interface TokenizeHandler {
  parse(chars: CharsBuffer, state: TokenizerState): void;
  parseTemplate?(kind: TemplateKind, state: TokenizerState): void;
  handleContentEnd?: (state: TokenizerState) => void;
}
