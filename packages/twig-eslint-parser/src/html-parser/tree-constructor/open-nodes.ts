import { NodeTypes } from '../constants/index.js';
import { END_TAG_OPTIONAL_ELEMENT_NAMES } from '../../html/syntax.js';
import { moveNodeEnd } from './node-from-token.js';
import type { OpenAttribute, OpenChild, OpenDocument, OpenNode, OpenTag, ParseError } from '../types/index.js';

export type TreeState = {
  readonly document: OpenDocument;
  /** The nodes still being read, outermost first. */
  readonly openNodes: OpenNode[];
  /** The last attribute of the open tag being read. */
  openAttribute: OpenAttribute | undefined;
  readonly errors: ParseError[];
  readonly voidElements: ReadonlySet<string>;
  readonly templateNamedTags: Set<OpenTag>;
  readonly selfClosedTagsByName: Map<string, OpenTag>;
};

export function currentNodeOf(state: TreeState): OpenDocument | OpenNode {
  return state.openNodes.at(-1) ?? state.document;
}

/** Finds the node that new children belong to, or `undefined` when the current node cannot hold any. */
export function findParent(state: TreeState): OpenDocument | OpenTag | undefined {
  const node = currentNodeOf(state);

  return node.type === NodeTypes.Document || node.type === NodeTypes.Tag ? node : undefined;
}

export function appendChild(state: TreeState, child: OpenChild): void {
  findParent(state)?.children.push(child);
}

export function openChild(state: TreeState, child: OpenNode): void {
  const parent = findParent(state);

  if (!parent) {
    return;
  }

  parent.children.push(child);
  state.openNodes.push(child);
}

function extendToLastChild(tag: OpenTag): void {
  const lastChild = tag.children.at(-1);

  if (lastChild && lastChild.range[1] > tag.range[1]) {
    moveNodeEnd(tag, lastChild);
  }
}

function reportUnclosedElement(state: TreeState, node: OpenNode): void {
  const isEndTagOptional = node.type === NodeTypes.Tag && END_TAG_OPTIONAL_ELEMENT_NAMES.has(node.name);

  if (!('openStart' in node) || !node.openEnd || isEndTagOptional) {
    return;
  }

  state.errors.push({
    code: 'x-unclosed-element',
    range: [node.openStart.range[0], node.openEnd.range[1]],
    element: node,
  } as ParseError);
}

/** Leaves the innermost open node without an end tag, so it ends where its last child does. */
export function leaveCurrentNodeUnclosed(state: TreeState): void {
  const node = state.openNodes.pop();

  if (!node) {
    return;
  }

  if (node.type === NodeTypes.Tag) {
    extendToLastChild(node);
  }

  reportUnclosedElement(state, node);
}
