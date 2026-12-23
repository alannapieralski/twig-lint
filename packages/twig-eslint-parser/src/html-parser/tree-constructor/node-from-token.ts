import type { NodeTypes, TokenTypes } from '../constants/index.js';
import type { SourceLocation } from '../../source-text.js';
import type { AnyToken, BaseNode, CompositeNode, CompositeToken, Range, SimpleNode } from '../types/index.js';

type Position = {
  range: Range;
  loc: SourceLocation;
};

type NodeTypeOf<Type extends TokenTypes> = Extract<NodeTypes, `${Type}`>;

type NodeFrom<Token extends AnyToken> = Token extends CompositeToken<infer Type>
  ? CompositeNode<Exclude<NodeTypeOf<Type>, NodeTypes.Template | NodeTypes.Part>>
  : SimpleNode<NodeTypeOf<Token['type']>>;

/** Copies the range and location, because nodes are changed after they are made and tokens are returned too. */
export function copyPosition({ range, loc }: Position): Position {
  return {
    range: [...range],
    loc: {
      start: {
        ...loc.start 
      },
      end: {
        ...loc.end 
      },
    },
  };
}

export function createNodeFrom<Token extends AnyToken>(token: Token): NodeFrom<Token> {
  const node = {
    type: token.type,
    value: token.value,
    ...copyPosition(token),
    ...('parts' in token && token.parts && {
      parts: token.parts 
    }),
  };

  return node as unknown as NodeFrom<Token>;
}

export function moveNodeEnd(node: BaseNode, { range, loc }: Position): void {
  node.range[1] = range[1];

  node.loc.end = {
    ...loc.end 
  };
}
