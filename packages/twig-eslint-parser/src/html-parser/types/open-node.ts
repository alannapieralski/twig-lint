import type { NodeTypes } from '../constants/index.js';
import type { AttributeNode, CommentNode, DoctypeNode, DocumentNode, RawContentNode, TagNode, TextNode, BaseNode, CompositeNode, SimpleNode } from './node.js';

type PartialBy<Node, Key extends keyof Node> = Omit<Node, Key> & Partial<Pick<Node, Key>>;

/** `<a ="b">` makes an attribute without a key. */
export type OpenAttribute = PartialBy<AttributeNode, 'key'>;

export type OpenTag = PartialBy<Omit<TagNode, 'attributes' | 'children'>, 'openEnd' | 'selfClosing'> & {
  attributes: OpenAttribute[];
  children: OpenChild[];
};

export type OpenRawTextElement = BaseNode & {
  type: NodeTypes.ScriptTag | NodeTypes.StyleTag;
  attributes: OpenAttribute[];
  openStart: SimpleNode<NodeTypes.OpenScriptTagStart | NodeTypes.OpenStyleTagStart>;
  openEnd?: SimpleNode<NodeTypes.OpenScriptTagEnd | NodeTypes.OpenStyleTagEnd>;
  value?: CompositeNode<NodeTypes.ScriptTagContent | NodeTypes.StyleTagContent>;
  close?: SimpleNode<NodeTypes.CloseScriptTag | NodeTypes.CloseStyleTag>;
};

export type OpenComment = PartialBy<CommentNode, 'value' | 'close'>;

export type OpenDoctype = PartialBy<DoctypeNode, 'close'>;

/** A node whose parts are missing until their tokens are read, or for good when the template ends first. */
export type OpenNode = OpenTag | OpenRawTextElement | OpenComment | OpenDoctype;

export type OpenChild = OpenNode | TextNode | RawContentNode;

export type OpenDocument = Omit<DocumentNode, 'children'> & {
  children: OpenChild[];
};
