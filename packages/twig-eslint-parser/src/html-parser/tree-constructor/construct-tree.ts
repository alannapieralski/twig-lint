import { NodeTypes } from '../constants/index.js';
import { VOID_ELEMENT_NAMES } from '../../html/syntax.js';
import { leaveCurrentNodeUnclosed } from './open-nodes.js';
import { readToken } from './token-handlers.js';
import type { AnyToken, DocumentNode, OpenDocument, ParseError, Range } from '../types/index.js';
import type { SourceLocation } from '../../source-text.js';
import type { TreeState } from './open-nodes.js';

export type MarkupTree = {
  ast: DocumentNode;
  errors: ParseError[];
};

const EMPTY_RANGE: Range = [0, 0];

const EMPTY_LOC: SourceLocation = {
  start: {
    line: 1,
    column: 0,
  },
  end: {
    line: 1,
    column: 0,
  },
};

function createDocument(tokens: readonly AnyToken[]): OpenDocument {
  const firstToken = tokens[0];
  const lastToken = tokens.at(-1);

  if (!firstToken || !lastToken) {
    return {
      type: NodeTypes.Document,
      range: EMPTY_RANGE,
      children: [],
      loc: EMPTY_LOC,
    };
  }

  return {
    type: NodeTypes.Document,
    range: [0, lastToken.range[1]],
    children: [],
    loc: {
      start: {
        line: 1,
        column: firstToken.loc.start.column,
      },
      end: {
        ...lastToken.loc.end,
      },
    },
  };
}

export function constructTree(tokens: readonly AnyToken[], extraVoidElements: readonly string[]): MarkupTree {
  const state: TreeState = {
    document: createDocument(tokens),
    openNodes: [],
    openAttribute: undefined,
    errors: [],
    voidElements: new Set([...VOID_ELEMENT_NAMES, ...extraVoidElements.map((name) => name.toLowerCase())]),
    templateNamedTags: new Set(),
    selfClosedTagsByName: new Map(),
  };

  for (const token of tokens) {
    readToken(token.type, token, state);
  }

  while (state.openNodes.length > 0) {
    leaveCurrentNodeUnclosed(state);
  }

  return {
    ast: state.document as DocumentNode,
    errors: state.errors,
  };
}
