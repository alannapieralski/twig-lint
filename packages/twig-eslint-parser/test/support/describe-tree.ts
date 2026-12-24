import type { EstreeNode } from '../../src/estree.js';

type NodeList = readonly EstreeNode[];

const SLICE_FROM_THE_START = '0';
const SLICE_TO_THE_END = 'null';
const SMALLEST_NUMBER_PHP_WRITES_IN_FULL = 1e-4;
const SMALLEST_NUMBER_PHP_WRITES_WITH_AN_EXPONENT = 1e17;

function describeNumber(value: number): string {
  const isTiny = value !== 0 && value < SMALLEST_NUMBER_PHP_WRITES_IN_FULL;
  const isHuge = Number.isFinite(value) && value >= SMALLEST_NUMBER_PHP_WRITES_WITH_AN_EXPONENT;

  return isTiny || isHuge ? value.toExponential() : JSON.stringify(value);
}

function describeLiteral(value: unknown): string {
  return typeof value === 'number' ? describeNumber(value) : JSON.stringify(value);
}

function describeArgument(argument: EstreeNode): string {
  if (argument.type !== 'AssignmentExpression') {
    return describeExpression(argument);
  }

  const { left, right } = argument as unknown as {
    left: EstreeNode;
    right: EstreeNode 
  };

  if (left.type !== 'Identifier') {
    return describeExpression(argument);
  }

  return `${String(left['name'])}: ${describeExpression(right)}`;
}

function describeArguments(args: NodeList): string {
  return `(${args.map(describeArgument).join(', ')})`;
}

function describeTestName(twigTest: unknown, test: EstreeNode): string {
  const testArguments = test.type === 'CallExpression' ? describeArguments(test['arguments'] as NodeList) : '';

  return `${String(twigTest)}${testArguments}`;
}

function describeTest(node: EstreeNode): string {
  const subject = describeExpression(node['left'] as EstreeNode);
  const testName = describeTestName(node['twigTest'], node['right'] as EstreeNode);
  const described = testName === 'true' ? subject : `(${subject} is ${testName})`;

  return node['twigOperator'] === 'is not' ? `(not ${described})` : described;
}

function describeStringParts(node: EstreeNode): string[] {
  const isTwoStringsSideBySide = node.type === 'BinaryExpression' && node['twigOperator'] === undefined;

  if (isTwoStringsSideBySide) {
    return [...describeStringParts(node['left'] as EstreeNode), ...describeStringParts(node['right'] as EstreeNode)];
  }

  if (node.type !== 'TemplateLiteral') {
    return [describeExpression(node)];
  }

  const quasis = node['quasis'] as readonly {
    value: {
      cooked: string 
    } 
  }[];

  const expressions = node['expressions'] as NodeList;

  if (expressions.length === 0) {
    return [JSON.stringify(quasis[0]?.value.cooked)];
  }

  return quasis.flatMap(({ value }, index) => {
    const text = value.cooked === '' ? [] : [JSON.stringify(value.cooked)];
    const expression = expressions[index];

    return expression ? [...text, describeExpression(expression)] : text;
  });
}

function describeString(node: EstreeNode): string {
  return describeStringParts(node).reduce((left, right) => `(${left} ~ ${right})`);
}

function describeSlice(slice: EstreeNode): string {
  const bounds = (slice['expressions'] as NodeList).map(describeExpression);
  const start = slice['hasSliceStart'] ? bounds.shift() : SLICE_FROM_THE_START;
  const length = slice['hasSliceLength'] ? bounds.shift() : SLICE_TO_THE_END;

  return `["slice"](${start}, ${length})`;
}

function describeMember(node: EstreeNode): string {
  const object = describeExpression(node['object'] as EstreeNode);
  const property = node['property'] as EstreeNode;

  if (property['twigOperator'] === ':') {
    return `${object}${describeSlice(property)}`;
  }

  const name = node['computed'] ? describeExpression(property) : JSON.stringify(property['name']);

  return `${object}${node['optional'] ? '?' : ''}[${name}]`;
}

function describeProperty(property: EstreeNode): string {
  if (property.type !== 'Property') {
    return describeExpression(property);
  }

  const key = property['key'] as EstreeNode;
  const isName = key.type === 'Identifier' && !property['computed'];
  const describedKey = isName ? JSON.stringify(key['name']) : describeExpression(key);

  return `${describedKey}: ${describeExpression(property['value'] as EstreeNode)}`;
}

function describeElement(element: EstreeNode | null, index: number): string {
  if (element?.type === 'SpreadElement') {
    return describeExpression(element);
  }

  return `${index}: ${element ? describeExpression(element) : ''}`;
}

function describeOperation(node: EstreeNode, operator: unknown): string {
  return `(${describeExpression(node['left'] as EstreeNode)} ${String(operator)} ${describeExpression(node['right'] as EstreeNode)})`;
}

function describeBinary(node: EstreeNode): string {
  if (node['twigTest'] !== undefined) {
    return describeTest(node);
  }

  return node['twigOperator'] === undefined ? describeString(node) : describeOperation(node, node['twigOperator']);
}

function describeLogical(node: EstreeNode): string {
  const isTernaryWithoutElse = node['twigOperator'] === '?';

  if (isTernaryWithoutElse) {
    return `(${describeExpression(node['left'] as EstreeNode)} ? ${describeExpression(node['right'] as EstreeNode)} : "")`;
  }

  const isElvisWithSpaces = node['twigOperator'] === '? :';

  return describeOperation(node, isElvisWithSpaces ? '?:' : node['twigOperator']);
}

function describeUnary(node: EstreeNode): string {
  const operator = node['twigOperator'] === 'not' ? 'not ' : String(node['twigOperator']);

  return `(${operator}${describeExpression(node['argument'] as EstreeNode)})`;
}

function describeConditional(node: EstreeNode): string {
  const test = describeExpression(node['test'] as EstreeNode);
  const consequent = describeExpression(node['consequent'] as EstreeNode);
  const alternate = describeExpression(node['alternate'] as EstreeNode);

  return `(${test} ? ${consequent} : ${alternate})`;
}

function describeArrowFunction(node: EstreeNode): string {
  const names = (node['params'] as NodeList).map((parameter) => String(parameter['name']));

  return `((${names.join(', ')}) => ${describeExpression(node['body'] as EstreeNode)})`;
}

/**
 * Writes an expression of our tree in the form tools/twig-oracle/describe-tree.php writes Twig's, where every operator
 * is bracketed: `a - b - c` reads `((a - b) - c)`.
 *
 * @param node - The expression's ESTree node.
 * @returns The expression as text.
 */
export function describeExpression(node: EstreeNode): string {
  switch (node.type) {
    case 'ArrayExpression':
    case 'ArrayPattern':
      return `{${(node['elements'] as readonly (EstreeNode | null)[]).map(describeElement).join(', ')}}`;
    case 'ArrowFunctionExpression':
      return describeArrowFunction(node);
    case 'AssignmentExpression':
      return describeOperation(node, '=');
    case 'BinaryExpression':
      return describeBinary(node);
    case 'CallExpression':
      return `${describeExpression(node['callee'] as EstreeNode)}${describeArguments(node['arguments'] as NodeList)}`;
    case 'ChainExpression':
      return describeExpression(node['expression'] as EstreeNode);
    case 'ConditionalExpression':
      return describeConditional(node);
    case 'Identifier':
      return String(node['name']);
    case 'Literal':
      return describeLiteral(node['value']);
    case 'LogicalExpression':
      return describeLogical(node);
    case 'MemberExpression':
      return describeMember(node);
    case 'ObjectExpression':
    case 'ObjectPattern':
      return `{${(node['properties'] as NodeList).map(describeProperty).join(', ')}}`;
    case 'SequenceExpression':
      return `(${(node['expressions'] as NodeList).map(describeExpression).join(` ${String(node['twigOperator'])} `)})`;
    case 'SpreadElement':
      return `(...${describeExpression(node['argument'] as EstreeNode)})`;
    case 'TemplateLiteral':
      return describeString(node);
    case 'UnaryExpression':
      return describeUnary(node);
    default:
      throw new Error(`test/support/describe-tree.ts cannot describe ${node.type} yet.`);
  }
}

function describeList(node: EstreeNode, isList: boolean): string {
  return isList ? (node['elements'] as NodeList).map(describeExpression).join(', ') : describeExpression(node);
}

function describeSet(statement: EstreeNode): string {
  const [declarator] = statement['declarations'] as [EstreeNode];
  const id = declarator['id'] as EstreeNode;
  const init = declarator['init'] as EstreeNode | null;
  const hasSeveralTargets = id.type === 'ArrayPattern';
  const names = describeList(id, hasSeveralTargets);

  return init ? `${names} = ${describeList(init, hasSeveralTargets)}` : names;
}

function describeFor(statement: EstreeNode): string {
  const names = describeSet(statement['left'] as EstreeNode);

  return `${names} in ${describeExpression(statement['right'] as EstreeNode)}`;
}

function describeInclude(statement: EstreeNode): string {
  const call = statement['expression'] as EstreeNode;

  return (call['arguments'] as NodeList).map(describeExpression).join(' with ');
}

/**
 * Writes the statement our parser builds for a block in the form tools/twig-oracle/describe-tree.php writes Twig's.
 *
 * @param statement - The block's statement in `twigBody`.
 * @param tagName - The block's tag, or `undefined` for `{{ }}`.
 * @returns The block's tree as text.
 */
export function describeTree(statement: EstreeNode, tagName: string | undefined): string {
  switch (tagName) {
    case 'set':
      return describeSet(statement);
    case 'for':
      return describeFor(statement);
    case 'include':
    case 'embed':
      return describeInclude(statement);
    default:
      return describeExpression(statement['expression'] as EstreeNode);
  }
}
