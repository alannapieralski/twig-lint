import type { NodeTypes } from '../constants/index.js';
import type { Range } from './range.js';
import type { SourceLocation } from '../../source-text.js';

export interface BaseNode {
  type: NodeTypes;
  range: Range;
  loc: SourceLocation;
}

export interface SimpleNode<T extends NodeTypes> extends BaseNode {
  type: T;
  value: string;
}

interface PartNodeBase<T extends Exclude<NodeTypes, NodeTypes.Part>>
  extends BaseNode {
  type: NodeTypes.Part;
  partOf: T;
  value: string;
}

interface TemplateNodeBase<
  T extends Exclude<NodeTypes, NodeTypes.Template | NodeTypes.Part>
> extends BaseNode {
  type: NodeTypes.Template;
  partOf: T;
  open: SimpleNode<NodeTypes.OpenTemplate>;
  close: SimpleNode<NodeTypes.CloseTemplate>;
}

export interface CompositeNode<
  T extends Exclude<NodeTypes, NodeTypes.Template | NodeTypes.Part>
> extends BaseNode {
  parts: (PartNodeBase<T> | TemplateNodeBase<T>)[];
  value: string;
}

export interface DocumentNode extends BaseNode {
  type: NodeTypes.Document;
}

export type TextNode = CompositeNode<NodeTypes.Text>;

export type RawContentNode = CompositeNode<NodeTypes.RawContent>;

export interface TagNode extends BaseNode {
  type: NodeTypes.Tag;
  selfClosing: boolean;
  name: string;
  openStart: OpenTagStartNode;
  openEnd: OpenTagEndNode;
  close?: CloseTagNode;
}

type OpenTagStartNode = SimpleNode<NodeTypes.OpenTagStart>;

type OpenTagEndNode = SimpleNode<NodeTypes.OpenTagEnd>;

type CloseTagNode = SimpleNode<NodeTypes.CloseTag>;

export interface AttributeNode extends BaseNode {
  type: NodeTypes.Attribute;
  key: AttributeKeyNode;
  value?: AttributeValueNode;
  startWrapper?: AttributeValueWrapperStartNode;
  endWrapper?: AttributeValueWrapperEndNode;
}

type AttributeKeyNode = CompositeNode<NodeTypes.AttributeKey>;

type AttributeValueNode = CompositeNode<NodeTypes.AttributeValue>;

type AttributeValueWrapperStartNode =
  SimpleNode<NodeTypes.AttributeValueWrapperStart>;

type AttributeValueWrapperEndNode =
  SimpleNode<NodeTypes.AttributeValueWrapperEnd>;

export interface CommentNode extends BaseNode {
  type: NodeTypes.Comment;
  open: CommentOpenNode;
  close: CommentCloseNode;
  value: CommentContentNode;
}

type CommentOpenNode = SimpleNode<NodeTypes.CommentOpen>;

type CommentCloseNode = SimpleNode<NodeTypes.CommentClose>;

type CommentContentNode = CompositeNode<NodeTypes.CommentContent>;

export interface DoctypeNode extends BaseNode {
  type: NodeTypes.Doctype;
  open: DoctypeOpenNode;
  close: DoctypeCloseNode;
  attributes: DoctypeAttributeNode[];
}

type DoctypeOpenNode = SimpleNode<NodeTypes.DoctypeOpen>;

type DoctypeCloseNode = SimpleNode<NodeTypes.DoctypeClose>;

interface DoctypeAttributeNode extends BaseNode {
  type: NodeTypes.DoctypeAttribute;
  startWrapper?: DoctypeAttributeWrapperStartNode;
  value?: DoctypeAttributeValueNode;
  endWrapper?: DoctypeAttributeWrapperEndNode;
}

type DoctypeAttributeValueNode =
  SimpleNode<NodeTypes.DoctypeAttributeValue>;

type DoctypeAttributeWrapperStartNode =
  SimpleNode<NodeTypes.DoctypeAttributeWrapperStart>;

type DoctypeAttributeWrapperEndNode =
  SimpleNode<NodeTypes.DoctypeAttributeWrapperEnd>;
