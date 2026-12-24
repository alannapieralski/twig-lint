import type { Range } from './range.js';

type AttributeWrapper = {
  readonly value: string;
  readonly range: Range 
};
type AttributeKey = {
  readonly value: string 
};

export type AttributeNode = {
  readonly type: 'Attribute';
  readonly range: [number, number];
  readonly key?: AttributeKey;
  readonly value?: {
    readonly value: string;
    readonly range: Range;
    readonly parts?: readonly {
      readonly type: string;
      readonly value: string 
    }[] 
  };
  readonly startWrapper?: AttributeWrapper;
  readonly endWrapper?: AttributeWrapper;
};

export type NamedAttributeNode = AttributeNode & {
  readonly key: AttributeKey 
};

export type AttributeOwner = {
  readonly type: string;
  readonly attributes: readonly AttributeNode[] 
};

export type OmittedAttribute = {
  readonly name: string;
  readonly range: Range;
  readonly attribute: AttributeNode;
  readonly owner: AttributeOwner 
};

export function isAttributeNode(value: unknown): value is AttributeNode {
  return typeof value === 'object' && value !== null && (value as {
    type?: unknown 
  }).type === 'Attribute';
}

export function isNamedAttribute(attribute: AttributeNode): attribute is NamedAttributeNode {
  return attribute.key !== undefined;
}

export function containsTwig(attribute: AttributeNode): boolean {
  return attribute.value?.parts?.some((part) => part.type === 'Template') ?? false;
}

export function omitInterpolatedAttributes(root: unknown, attributeNames: ReadonlySet<string>): OmittedAttribute[] {
  if (attributeNames.size === 0) {
    return [];
  }

  const omitted: OmittedAttribute[] = [];
  const visited = new WeakSet<object>();

  const shouldOmit = (attribute: AttributeNode): attribute is NamedAttributeNode => {
    if (!isNamedAttribute(attribute)) {
      return false;
    }

    const isListedName = attributeNames.has(attribute.key.value.toLowerCase());

    return isListedName && containsTwig(attribute);
  };

  const pending: unknown[] = [root];

  while (pending.length > 0) {
    const value = pending.pop();

    if (typeof value !== 'object' || value === null || visited.has(value)) {
      continue;
    }

    visited.add(value);

    const node = value as Record<string, unknown>;
    const attributes = node['attributes'];

    if (Array.isArray(attributes) && attributes.every(isAttributeNode)) {
      const owner = node as unknown as AttributeOwner;

      for (const attribute of attributes.filter(shouldOmit)) {
        omitted.push({
          name: attribute.key.value,
          range: attribute.range,
          attribute,
          owner 
        });
      }

      node['attributes'] = attributes.filter((attribute) => !shouldOmit(attribute));
    }

    for (const [key, child] of Object.entries(node)) {
      if (key !== 'parent') {
        pending.push(child);
      }
    }
  }

  return omitted.toSorted((first, second) => first.range[0] - second.range[0]);
}
