import type { ConstructTreeContextTypes } from '../constants/index.js';
import type { DocumentNode } from './node.js';
import type { AnyContextualNode } from './contextual-node.js';
import type { ParseError } from './parse-error.js';

export type ConstructTreeState<N extends AnyContextualNode> = {
  caretPosition: number;
  currentContext: {
    type: ConstructTreeContextTypes;
    parentRef?: any;
    content?: any[];
  };
  currentNode: N;
  rootNode: DocumentNode;
  voidElements: ReadonlySet<string>;
  errors: ParseError[];
  selfClosedElementsByName: Map<string, AnyContextualNode>;
  templateNamedElements: Set<AnyContextualNode>;
};
