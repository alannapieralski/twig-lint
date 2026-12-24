import type { DocumentNode } from './node.js';
import type { TokenAdapter } from './token-adapter.js';
import type { AnyToken } from './token.js';
import type { TemplateInfo } from './template.js';

export type ParseResult = {
  ast: DocumentNode;
  tokens: AnyToken[];
};

export type Options = {
  tokenAdapter?: TokenAdapter;
  rawContentTags?: string[];
  voidElements?: string[];
  templateInfos?: TemplateInfo[];
};
