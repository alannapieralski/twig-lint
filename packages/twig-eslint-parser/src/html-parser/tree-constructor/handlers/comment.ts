import { TokenTypes } from '../../constants/index.js';
import { createNodeFrom, updateNodeEnd } from '../../utils/index.js';
import type {
  AnyToken,
  CommentContentNode,
  CommentCloseNode,
  CommentOpenNode,
  ConstructTreeState,
  ContextualCommentNode,
} from '../../types/index.js';

function handleCommentOpen(
  state: ConstructTreeState<ContextualCommentNode>,
  token: AnyToken
) {
  state.currentNode.open = createNodeFrom(token) as CommentOpenNode;

  state.caretPosition++;

  return state;
}

function handleCommentContent(
  state: ConstructTreeState<ContextualCommentNode>,
  token: AnyToken
) {
  state.currentNode.value = createNodeFrom(token) as CommentContentNode;
  updateNodeEnd(state.currentNode, token);
  state.caretPosition++;

  return state;
}

function handleCommentClose(
  state: ConstructTreeState<ContextualCommentNode>,
  token: AnyToken
) {
  state.currentNode.close = createNodeFrom(token) as CommentCloseNode;
  updateNodeEnd(state.currentNode, token);

  state.currentNode = state.currentNode.parentRef;
  state.currentContext = state.currentContext.parentRef;
  state.caretPosition++;

  return state;
}

export function construct(
  token: AnyToken,
  state: ConstructTreeState<ContextualCommentNode>
) {
  if (token.type === TokenTypes.CommentOpen) {
    return handleCommentOpen(state, token);
  }

  if (token.type === TokenTypes.CommentContent) {
    return handleCommentContent(state, token);
  }

  if (token.type === TokenTypes.CommentClose) {
    return handleCommentClose(state, token);
  }

  state.caretPosition++;

  return state;
}
