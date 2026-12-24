type MarkupNode = {
  readonly type: string;
  readonly range: readonly [number, number];
  readonly name?: string;
  readonly value?: unknown;
  readonly selfClosing?: boolean;
  readonly [key: string]: unknown;
};

const CHILD_KEYS_IN_SOURCE_ORDER = [
  'open', 'openStart', 'attributes', 'key', 'startWrapper', 'value', 'endWrapper', 'openEnd', 'children', 'parts', 'close',
];

const INDENTATION = '  ';

function isMarkupNode(value: unknown): value is MarkupNode {
  return typeof value === 'object' && value !== null && 'type' in value;
}

function describeNode(node: MarkupNode, label: string): string {
  const details = [
    `${label}${node.type}`,
    `${node.range[0]}-${node.range[1]}`,
    ...(node.name === undefined ? [] : [`<${node.name}>`]),
    ...(typeof node.value === 'string' ? [JSON.stringify(node.value)] : []),
    ...(node.selfClosing ? ['self-closing'] : []),
  ];

  return details.join(' ');
}

function describeLines(node: MarkupNode, label: string, indentation: string): string[] {
  const childLines = CHILD_KEYS_IN_SOURCE_ORDER.flatMap((key) => {
    const child = node[key];
    const childLabel = Array.isArray(child) ? '' : `${key}: `;
    const childNodes = [child].flat().filter(isMarkupNode);

    return childNodes.flatMap((childNode) => describeLines(childNode, childLabel, indentation + INDENTATION));
  });

  return [`${indentation}${describeNode(node, label)}`, ...childLines];
}

/**
 * Writes a markup tree as text, one line per node with its type, range, name and text.
 *
 * @param document - The `Document` node of a parsed template.
 * @returns The lines, each child indented under its parent.
 */
export function describeMarkupTree(document: unknown): string {
  if (!isMarkupNode(document)) {
    throw new Error('Expected a markup node to describe.');
  }

  return `${describeLines(document, '', '').join('\n')}\n`;
}
