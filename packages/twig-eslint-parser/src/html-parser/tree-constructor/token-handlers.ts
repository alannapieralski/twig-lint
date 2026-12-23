import { NodeTypes, TokenTypes } from '../constants/index.js';
import { pairingKeyOf } from '../utils/tag-name.js';
import { copyPosition, createNodeFrom, moveNodeEnd } from './node-from-token.js';
import { appendChild, currentNodeOf, findParent, leaveCurrentNodeUnclosed, openChild } from './open-nodes.js';
import type { AnyToken, OpenAttribute, OpenRawTextElement, OpenTag, ParseError } from '../types/index.js';
import type { TreeState } from './open-nodes.js';

type TokenType = AnyToken['type'];
type TokenOf<Type extends TokenType> = Extract<AnyToken, {
  type: Type;
}>;
type TokenHandlers = { readonly [Type in TokenType]: (token: TokenOf<Type>, state: TreeState) => void };

const RAW_TEXT_ELEMENT_TYPES = {
  [TokenTypes.OpenScriptTagStart]: NodeTypes.ScriptTag,
  [TokenTypes.OpenScriptTagEnd]: NodeTypes.ScriptTag,
  [TokenTypes.ScriptTagContent]: NodeTypes.ScriptTag,
  [TokenTypes.CloseScriptTag]: NodeTypes.ScriptTag,
  [TokenTypes.OpenStyleTagStart]: NodeTypes.StyleTag,
  [TokenTypes.OpenStyleTagEnd]: NodeTypes.StyleTag,
  [TokenTypes.StyleTagContent]: NodeTypes.StyleTag,
  [TokenTypes.CloseStyleTag]: NodeTypes.StyleTag,
} as const;

function readContent(token: TokenOf<TokenTypes.Text | TokenTypes.RawContent>, state: TreeState): void {
  appendChild(state, createNodeFrom(token));
}

function startTag(token: TokenOf<TokenTypes.OpenTagStart>, state: TreeState): void {
  const tag: OpenTag = {
    type: NodeTypes.Tag,
    ...copyPosition(token),
    attributes: [],
    children: [],
    openStart: createNodeFrom(token),
    name: token.name,
  };

  if (token.isNameTemplate) {
    state.templateNamedTags.add(tag);
  }

  openChild(state, tag);
}

function endOpenTag(token: TokenOf<TokenTypes.OpenTagEnd>, state: TreeState): void {
  const tag = currentNodeOf(state);

  state.openAttribute = undefined;

  if (tag.type !== NodeTypes.Tag) {
    return;
  }

  const isSelfClosed = token.value === '/>';

  tag.openEnd = createNodeFrom(token);
  tag.selfClosing = isSelfClosed || state.voidElements.has(tag.name);
  moveNodeEnd(tag, token);

  if (isSelfClosed) {
    state.selfClosedTagsByName.set(pairingKeyOf(tag.name), tag);
  }

  if (tag.selfClosing) {
    state.openNodes.pop();
  }
}

/** Finds the innermost open tag of the same name, or the innermost one when a template is either name. */
function findTagClosedBy(token: TokenOf<TokenTypes.CloseTag>, state: TreeState): OpenTag | undefined {
  const closeTagKey = pairingKeyOf(token.name);

  const sameNamedTag = state.openNodes.findLast(
    (node): node is OpenTag => node.type === NodeTypes.Tag && pairingKeyOf(node.name) === closeTagKey,
  );

  const currentNode = currentNodeOf(state);

  if (sameNamedTag || currentNode.type !== NodeTypes.Tag || state.voidElements.has(token.name)) {
    return sameNamedTag;
  }

  const isEitherNameTemplate = token.isNameTemplate || state.templateNamedTags.has(currentNode);

  return isEitherNameTemplate ? currentNode : undefined;
}

function reportInvalidEndTag(token: TokenOf<TokenTypes.CloseTag>, state: TreeState): void {
  if (state.voidElements.has(token.name)) {
    return;
  }

  const currentNode = currentNodeOf(state);

  state.errors.push({
    code: 'x-invalid-end-tag',
    range: [...token.range],
    name: token.name,
    openElement: currentNode.type === NodeTypes.Tag ? currentNode : undefined,
    selfClosedElement: state.selfClosedTagsByName.get(pairingKeyOf(token.name)),
  } as ParseError);
}

function closeTag(token: TokenOf<TokenTypes.CloseTag>, state: TreeState): void {
  if (!findParent(state)) {
    return;
  }

  const closedTag = findTagClosedBy(token, state);

  if (!closedTag) {
    reportInvalidEndTag(token, state);

    return;
  }

  while (currentNodeOf(state) !== closedTag) {
    leaveCurrentNodeUnclosed(state);
  }

  closedTag.close = createNodeFrom(token);
  moveNodeEnd(closedTag, token);
  state.openNodes.pop();
}

function findRawTextElementOf(
  token: TokenOf<keyof typeof RAW_TEXT_ELEMENT_TYPES>,
  state: TreeState,
): OpenRawTextElement | undefined {
  const node = currentNodeOf(state);
  const isRawTextElement = node.type === NodeTypes.ScriptTag || node.type === NodeTypes.StyleTag;

  return isRawTextElement && node.type === RAW_TEXT_ELEMENT_TYPES[token.type] ? node : undefined;
}

/**
 * Opens a script or style element. When `rawContentTags` names the element, its end tag does not close it, and the
 * next start tag of the same name replaces its start.
 */
function startRawTextElement(
  token: TokenOf<TokenTypes.OpenScriptTagStart | TokenTypes.OpenStyleTagStart>,
  state: TreeState,
): void {
  const openElement = findRawTextElementOf(token, state);

  if (openElement) {
    openElement.openStart = createNodeFrom(token);
    moveNodeEnd(openElement, token);

    return;
  }

  openChild(state, {
    type: RAW_TEXT_ELEMENT_TYPES[token.type],
    ...copyPosition(token),
    attributes: [],
    openStart: createNodeFrom(token),
  });
}

function endRawTextOpenTag(
  token: TokenOf<TokenTypes.OpenScriptTagEnd | TokenTypes.OpenStyleTagEnd>,
  state: TreeState,
): void {
  const element = findRawTextElementOf(token, state);

  state.openAttribute = undefined;

  if (element) {
    element.openEnd = createNodeFrom(token);
    moveNodeEnd(element, token);
  }
}

function readRawText(
  token: TokenOf<TokenTypes.ScriptTagContent | TokenTypes.StyleTagContent>,
  state: TreeState,
): void {
  const element = findRawTextElementOf(token, state);

  if (element) {
    element.value = createNodeFrom(token);
    moveNodeEnd(element, token);
  }
}

function closeRawTextElement(
  token: TokenOf<TokenTypes.CloseScriptTag | TokenTypes.CloseStyleTag>,
  state: TreeState,
): void {
  const element = findRawTextElementOf(token, state);

  if (element) {
    element.close = createNodeFrom(token);
    moveNodeEnd(element, token);
    state.openNodes.pop();
  }
}

function startAttribute(
  token: TokenOf<TokenTypes.AttributeKey | TokenTypes.AttributeAssignment>,
  state: TreeState,
): OpenAttribute {
  const element = currentNodeOf(state);

  const attribute: OpenAttribute = {
    type: NodeTypes.Attribute,
    ...copyPosition(token),
  };

  if ('openStart' in element) {
    element.attributes.push(attribute);
  }

  state.openAttribute = attribute;

  return attribute;
}

function readAttributeKey(token: TokenOf<TokenTypes.AttributeKey>, state: TreeState): void {
  const attribute = startAttribute(token, state);

  attribute.key = createNodeFrom(token);
}

function readAttributeAssignment(token: TokenOf<TokenTypes.AttributeAssignment>, state: TreeState): void {
  if (!state.openAttribute || state.openAttribute.value) {
    startAttribute(token, state);
  }
}

function readAttributeStartWrapper(token: TokenOf<TokenTypes.AttributeValueWrapperStart>, state: TreeState): void {
  const attribute = state.openAttribute;

  if (!attribute) {
    return;
  }

  attribute.startWrapper = createNodeFrom(token);

  if (!attribute.key) {
    Object.assign(attribute, copyPosition(token));
  }
}

function readAttributeValue(token: TokenOf<TokenTypes.AttributeValue>, state: TreeState): void {
  if (state.openAttribute) {
    state.openAttribute.value = createNodeFrom(token);
    moveNodeEnd(state.openAttribute, token);
  }
}

function readAttributeEndWrapper(token: TokenOf<TokenTypes.AttributeValueWrapperEnd>, state: TreeState): void {
  if (state.openAttribute) {
    state.openAttribute.endWrapper = createNodeFrom(token);
    moveNodeEnd(state.openAttribute, token);
  }
}

function startComment(token: TokenOf<TokenTypes.CommentOpen>, state: TreeState): void {
  openChild(state, {
    type: NodeTypes.Comment,
    ...copyPosition(token),
    open: createNodeFrom(token),
  });
}

function readCommentContent(token: TokenOf<TokenTypes.CommentContent>, state: TreeState): void {
  const comment = currentNodeOf(state);

  if (comment.type === NodeTypes.Comment) {
    comment.value = createNodeFrom(token);
    moveNodeEnd(comment, token);
  }
}

function closeComment(token: TokenOf<TokenTypes.CommentClose>, state: TreeState): void {
  const comment = currentNodeOf(state);

  if (comment.type === NodeTypes.Comment) {
    comment.close = createNodeFrom(token);
    moveNodeEnd(comment, token);
    state.openNodes.pop();
  }
}

function startDoctype(token: TokenOf<TokenTypes.DoctypeOpen>, state: TreeState): void {
  openChild(state, {
    type: NodeTypes.Doctype,
    ...copyPosition(token),
    attributes: [],
    open: createNodeFrom(token),
  });
}

function readDoctypeStartWrapper(
  token: TokenOf<TokenTypes.DoctypeAttributeWrapperStart>,
  state: TreeState,
): void {
  const doctype = currentNodeOf(state);

  if (doctype.type === NodeTypes.Doctype) {
    doctype.attributes.push({
      type: NodeTypes.DoctypeAttribute,
      ...copyPosition(token),
      startWrapper: createNodeFrom(token),
    });
  }
}

function readDoctypeValue(token: TokenOf<TokenTypes.DoctypeAttributeValue>, state: TreeState): void {
  const doctype = currentNodeOf(state);

  if (doctype.type !== NodeTypes.Doctype) {
    return;
  }

  const lastAttribute = doctype.attributes.at(-1);
  const value = createNodeFrom(token);

  if (lastAttribute && !lastAttribute.value) {
    lastAttribute.value = value;

    return;
  }

  doctype.attributes.push({
    type: NodeTypes.DoctypeAttribute,
    ...copyPosition(token),
    value,
  });
}

function readDoctypeEndWrapper(token: TokenOf<TokenTypes.DoctypeAttributeWrapperEnd>, state: TreeState): void {
  const doctype = currentNodeOf(state);
  const attribute = doctype.type === NodeTypes.Doctype ? doctype.attributes.at(-1) : undefined;

  if (attribute) {
    attribute.endWrapper = createNodeFrom(token);
    moveNodeEnd(attribute, token);
  }
}

function closeDoctype(token: TokenOf<TokenTypes.DoctypeClose>, state: TreeState): void {
  const doctype = currentNodeOf(state);

  if (doctype.type === NodeTypes.Doctype) {
    doctype.close = createNodeFrom(token);
    moveNodeEnd(doctype, token);
    state.openNodes.pop();
  }
}

const TOKEN_HANDLERS: TokenHandlers = {
  [TokenTypes.Text]: readContent,
  [TokenTypes.RawContent]: readContent,
  [TokenTypes.OpenTagStart]: startTag,
  [TokenTypes.OpenTagEnd]: endOpenTag,
  [TokenTypes.CloseTag]: closeTag,
  [TokenTypes.OpenScriptTagStart]: startRawTextElement,
  [TokenTypes.OpenScriptTagEnd]: endRawTextOpenTag,
  [TokenTypes.ScriptTagContent]: readRawText,
  [TokenTypes.CloseScriptTag]: closeRawTextElement,
  [TokenTypes.OpenStyleTagStart]: startRawTextElement,
  [TokenTypes.OpenStyleTagEnd]: endRawTextOpenTag,
  [TokenTypes.StyleTagContent]: readRawText,
  [TokenTypes.CloseStyleTag]: closeRawTextElement,
  [TokenTypes.AttributeKey]: readAttributeKey,
  [TokenTypes.AttributeAssignment]: readAttributeAssignment,
  [TokenTypes.AttributeValueWrapperStart]: readAttributeStartWrapper,
  [TokenTypes.AttributeValue]: readAttributeValue,
  [TokenTypes.AttributeValueWrapperEnd]: readAttributeEndWrapper,
  [TokenTypes.CommentOpen]: startComment,
  [TokenTypes.CommentContent]: readCommentContent,
  [TokenTypes.CommentClose]: closeComment,
  [TokenTypes.DoctypeOpen]: startDoctype,
  [TokenTypes.DoctypeAttributeWrapperStart]: readDoctypeStartWrapper,
  [TokenTypes.DoctypeAttributeValue]: readDoctypeValue,
  [TokenTypes.DoctypeAttributeWrapperEnd]: readDoctypeEndWrapper,
  [TokenTypes.DoctypeClose]: closeDoctype,
};

export function readToken<Type extends TokenType>(type: Type, token: TokenOf<Type>, state: TreeState): void {
  TOKEN_HANDLERS[type](token, state);
}
