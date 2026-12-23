import type { DocumentNode } from './node.js';
import type { ParseError } from './parse-error.js';
import type { TemplateInfo } from './template.js';
import type { AnyToken } from './token.js';

export type ParseOptions = {
  readonly templateInfos: readonly TemplateInfo[];
  readonly rawContentTags: readonly string[];
  readonly voidElements: readonly string[];
};

export type ParseResult = {
  ast: DocumentNode;
  tokens: AnyToken[];
  errors: ParseError[];
};
