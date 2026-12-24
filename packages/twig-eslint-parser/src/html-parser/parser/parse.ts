import { constructTree } from '../tree-constructor/construct-tree.js';
import { tokenize } from '../tokenizer/tokenize.js';
import type { ParseOptions, ParseResult } from '../types/index.js';

export function parse(html: string, options: ParseOptions): ParseResult {
  const { tokens, errors: tokenErrors } = tokenize(html, options);
  const { ast, errors: treeErrors } = constructTree(tokens, options.voidElements);

  return {
    ast,
    tokens,
    errors: [...tokenErrors, ...treeErrors],
  };
}
