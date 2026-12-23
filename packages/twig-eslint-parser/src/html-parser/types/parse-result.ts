import type { DocumentNode } from './node.js';
import type { AnyToken } from './token.js';
import type { ParseError } from './parse-error.js';

export type ParseResult = {
  ast: DocumentNode;
  tokens: AnyToken[];
  errors: ParseError[];
};
