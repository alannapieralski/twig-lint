import { BINARY_OPERATORS, POSTFIX_OPERATORS, PRECEDENCE_BY_OTHER_INFIX_OPERATOR, PREFIX_OPERATORS, TERNARY_PRECEDENCE, TEST_PRECEDENCE } from './operators.js';
import { parseMapping, parseSequence, parseStringExpression } from './literal-grammar.js';
import { CORE_TESTS } from './syntax.js';
import {
  advance,
  createIdentifier,
  createNode,
  createNumberLiteral,
  currentToken,
  describeUnexpectedToken,
  expect,
  isAt,
  parseDelimitedList,
  isWholeName,
  nextIf,
  outerEndOf,
  outerStartOf,
  startsWithName,
  TwigGrammarError,
  viewCurrentToken,
} from './token-stream.js';
import type { EstreeNode } from '../estree.js';
import type { BinaryOperator } from './operators.js';
import type { TwigTokenStream } from './token-stream.js';
import type { TwigToken } from './tokens.js';

type ParsedArguments = {
  readonly args: EstreeNode[];
  readonly end: number 
};

const ARROW_PARAMETERS = 'TwigArrowParameters';
const ARROW_ARGUMENT_MESSAGE = 'The arrow function argument must be a list of variables or a single variable.';
const LITERAL_VALUE_BY_NAME: ReadonlyMap<string, boolean | null> = new Map([['true', true], ['TRUE', true], ['false', false], ['FALSE', false], ['none', null], ['NONE', null], ['null', null], ['NULL', null]]);

const TWIG_CLASS_BY_NODE_TYPE: Readonly<Partial<Record<string, string>>> = {
  Literal: 'Twig\\Node\\Expression\\ConstantExpression',
  TemplateLiteral: 'Twig\\Node\\Expression\\ConstantExpression',
  MemberExpression: 'Twig\\Node\\Expression\\GetAttrExpression',
  CallExpression: 'Twig\\Node\\Expression\\FunctionExpression',
};

function twigClassOf(node: EstreeNode): string {
  return TWIG_CLASS_BY_NODE_TYPE[node.type] ?? 'Twig\\Node\\Expression\\AbstractExpression';
}

function createCall(stream: TwigTokenStream, callee: EstreeNode, parsedArguments: ParsedArguments): EstreeNode {
  return createNode(stream, 'CallExpression', outerStartOf(stream, callee), parsedArguments.end, {
    callee,
    arguments: parsedArguments.args,
    optional: false 
  });
}

function createMember(stream: TwigTokenStream, object: EstreeNode, property: EstreeNode, end: number, options: {
  readonly isComputed: boolean;
  readonly isOptional: boolean 
}): EstreeNode {
  return createNode(stream, 'MemberExpression', outerStartOf(stream, object), end, {
    object,
    property,
    computed: options.isComputed,
    optional: options.isOptional 
  });
}

function findInfixOperator(stream: TwigTokenStream): {
  readonly operator: string;
  readonly precedence: number 
} | undefined {
  const view = viewCurrentToken(stream);

  if (view.type !== 'operator') {
    return undefined;
  }

  const precedence = BINARY_OPERATORS[view.value]?.precedence ?? PRECEDENCE_BY_OTHER_INFIX_OPERATOR[view.value];

  return precedence === undefined ? undefined : {
    operator: view.value,
    precedence 
  };
}

function wrapInChain(stream: TwigTokenStream, expression: EstreeNode): EstreeNode {
  return createNode(stream, 'ChainExpression', expression.start, expression.end, {
    expression 
  });
}

/**
 * Reads an expression as Twig's Parser::parseExpression() does: a prefix or literal, then every infix operator that binds at least as tightly as the precedence given.
 *
 * @param stream - The block being read.
 * @param minimumPrecedence - The lowest precedence an infix operator needs to be taken into this expression.
 * @returns The expression's ESTree node.
 */
export function parseExpression(stream: TwigTokenStream, minimumPrecedence = 0): EstreeNode {
  let expression = parsePrefix(stream);
  let isOptionalChain = false;

  for (let infix = findInfixOperator(stream); infix && infix.precedence >= minimumPrecedence; infix = findInfixOperator(stream)) {
    if (isOptionalChain && !POSTFIX_OPERATORS.has(infix.operator)) {
      expression = wrapInChain(stream, expression);
      isOptionalChain = false;
    }

    advance(stream);
    isOptionalChain ||= infix.operator === '?.';
    expression = parseInfix(stream, expression, infix.operator);
  }

  if (expression.type === ARROW_PARAMETERS) {
    throw new TwigGrammarError(ARROW_ARGUMENT_MESSAGE);
  }

  return isOptionalChain ? wrapInChain(stream, expression) : expression;
}

function parseInfix(stream: TwigTokenStream, left: EstreeNode, operator: string): EstreeNode {
  switch (operator) {
    case '?':
      return parseTernary(stream, left);
    case 'is':
    case 'is not':
      return parseTest(stream, left, operator);
    case '.':
    case '?.':
      return parseAttribute(stream, left, operator === '?.');
    case '|':
      return parseFilter(stream, left);
    case '(':
      return parseFunctionCall(stream, left);
    case '[':
      return parseSubscript(stream, left);
    case '=>':
      return parseArrowFunction(stream, left);
    default:
      return parseBinary(stream, left, operator);
  }
}

function checkAssignmentTarget(target: EstreeNode): void {
  const isVariable = target.type === 'Identifier';
  const isList = target.type === 'ArrayExpression' || target.type === 'ObjectExpression';

  if (!isVariable && !isList) {
    throw new TwigGrammarError(`Cannot assign to "${twigClassOf(target)}", only variables can be assigned.`);
  }

  const entries = (target['elements'] ?? target['properties'] ?? []) as (EstreeNode | null)[];

  if (isList && entries.every((entry) => entry === null)) {
    throw new TwigGrammarError('Cannot destructure to an empty list of variables.');
  }
}

function toPattern(target: EstreeNode): EstreeNode {
  if (target.type === 'ArrayExpression') {
    const elements = (target['elements'] as (EstreeNode | null)[]).map((element) => element && toPattern(element));

    return {
      ...target,
      type: 'ArrayPattern',
      elements 
    };
  }

  if (target.type === 'ObjectExpression') {
    const properties = (target['properties'] as EstreeNode[]).map((property) => (property.type === 'Property' ? {
      ...property,
      value: toPattern(property['value'] as EstreeNode) 
    } : property));

    return {
      ...target,
      type: 'ObjectPattern',
      properties 
    };
  }

  return target;
}

function parseBinary(stream: TwigTokenStream, left: EstreeNode, twigOperator: string): EstreeNode {
  const operator = BINARY_OPERATORS[twigOperator] as BinaryOperator;

  if (operator.nodeType === 'AssignmentExpression') {
    checkAssignmentTarget(left);
  }

  const rightPrecedence = operator.associativity === 'left' ? operator.precedence + 1 : operator.precedence;
  const right = parseExpression(stream, rightPrecedence);
  const start = outerStartOf(stream, left);
  const end = outerEndOf(stream, right);

  switch (operator.nodeType) {
    case 'SequenceExpression':
      return createNode(stream, 'SequenceExpression', start, end, {
        expressions: [left, right],
        twigOperator 
      });
    case 'AssignmentExpression':
      return createNode(stream, 'AssignmentExpression', start, end, {
        operator: '=',
        left: toPattern(left),
        right 
      });
    default:
      return createNode(stream, operator.nodeType, start, end, {
        operator: operator.estreeOperator,
        twigOperator,
        left,
        right 
      });
  }
}

function parseTernary(stream: TwigTokenStream, test: EstreeNode): EstreeNode {
  const consequent = parseExpression(stream, TERNARY_PRECEDENCE);
  const start = outerStartOf(stream, test);

  if (!nextIf(stream, 'punctuation', ':')) {
    return createNode(stream, 'LogicalExpression', start, outerEndOf(stream, consequent), {
      operator: '&&',
      twigOperator: '?',
      left: test,
      right: consequent 
    });
  }

  const alternate = parseExpression(stream, TERNARY_PRECEDENCE);

  return createNode(stream, 'ConditionalExpression', start, outerEndOf(stream, alternate), {
    test,
    consequent,
    alternate 
  });
}

function parseTestArguments(stream: TwigTokenStream, testName: string): ParsedArguments | undefined {
  if (isAt(stream, 'operator', '(')) {
    return parseArguments(stream, true);
  }

  if (!CORE_TESTS.get(testName)?.hasOneMandatoryArgument) {
    return undefined;
  }

  const argument = parseExpression(stream, TEST_PRECEDENCE);

  return {
    args: [argument],
    end: outerEndOf(stream, argument) 
  };
}

function measureEditDistance(from: string, to: string): number {
  let previousRow = Array.from({
    length: to.length + 1 
  }, (_, index) => index);

  for (const [fromIndex, fromCharacter] of [...from].entries()) {
    const row = [fromIndex + 1];

    for (const [toIndex, toCharacter] of [...to].entries()) {
      const substitution = (previousRow[toIndex] ?? 0) + (fromCharacter === toCharacter ? 0 : 1);

      row.push(Math.min((previousRow[toIndex + 1] ?? 0) + 1, (row[toIndex] ?? 0) + 1, substitution));
    }

    previousRow = row;
  }

  return previousRow[to.length] ?? 0;
}

/**
 * Words the "Did you mean" part of an unknown-test message, as Twig's SyntaxError::addSuggestions() does: every core test
 * within a third of the name's length in edits, or that contains the name, closest first and in Twig's order on a tie.
 *
 * @param testName - The test name Twig does not know.
 * @returns The sentence to append, or "" when no test is close.
 */
function suggestCoreTests(testName: string): string {
  const distances = [...CORE_TESTS.keys()].map((name) => ({
    name,
    distance: measureEditDistance(testName, name) 
  }));

  const alternatives = distances.filter(({ name, distance }) => distance <= testName.length / 3 || name.includes(testName));

  alternatives.sort((first, second) => first.distance - second.distance);

  return alternatives.length > 0 ? ` Did you mean "${alternatives.map(({ name }) => name).join('", "')}"?` : '';
}

function readSecondWordOfTest(stream: TwigTokenStream, firstWord: TwigToken): TwigToken | undefined {
  if (!isAt(stream, 'name')) {
    return undefined;
  }

  const testName = `${firstWord.value} ${currentToken(stream).value}`;

  if (!CORE_TESTS.has(testName)) {
    throw new TwigGrammarError(`Unknown "${testName}" test.${suggestCoreTests(testName)}`);
  }

  return advance(stream);
}

function parseTest(stream: TwigTokenStream, subject: EstreeNode, twigOperator: 'is' | 'is not'): EstreeNode {
  const firstWord = expect(stream, 'name');
  const secondWord = readSecondWordOfTest(stream, firstWord);
  const testName = secondWord ? `${firstWord.value} ${secondWord.value}` : firstWord.value;
  const callee = createIdentifier(stream, firstWord);
  const testArguments = parseTestArguments(stream, testName);
  const test = testArguments ? createCall(stream, callee, testArguments) : callee;
  const end = testArguments?.end ?? (secondWord ?? firstWord).end;

  return createNode(stream, 'BinaryExpression', outerStartOf(stream, subject), end, {
    operator: twigOperator === 'is' ? '==' : '!=',
    twigOperator,
    twigTest: testName,
    left: subject,
    right: test 
  });
}

function parseAttributeName(stream: TwigTokenStream): {
  readonly property: EstreeNode;
  readonly isComputed: boolean 
} {
  const view = viewCurrentToken(stream);
  const isNameOrNumber = view.type === 'name' || view.type === 'number';
  const isOperatorSpelledLikeAName = view.type === 'operator' && startsWithName(view.value);

  if (!isNameOrNumber && !isOperatorSpelledLikeAName) {
    throw new TwigGrammarError(`Expected name or number, got value "${view.value}" of type "${view.type}".`);
  }

  const token = advance(stream);

  return view.type === 'number' ? {
    property: createNumberLiteral(stream, token),
    isComputed: true 
  } : {
    property: createIdentifier(stream, token),
    isComputed: false 
  };
}

function parseAttribute(stream: TwigTokenStream, object: EstreeNode, isOptional: boolean): EstreeNode {
  let member: EstreeNode;

  if (nextIf(stream, 'operator', '(')) {
    const property = parseExpression(stream);
    const closing = expect(stream, 'punctuation', ')');

    member = createMember(stream, object, property, closing.end, {
      isComputed: true,
      isOptional 
    });
  } else {
    const { property, isComputed } = parseAttributeName(stream);

    member = createMember(stream, object, property, property.end, {
      isComputed,
      isOptional 
    });
  }

  return isAt(stream, 'operator', '(') ? createCall(stream, member, parseArguments(stream, true)) : member;
}

function parseFilter(stream: TwigTokenStream, subject: EstreeNode): EstreeNode {
  const property = createIdentifier(stream, expect(stream, 'name'));

  const member = createMember(stream, subject, property, property.end, {
    isComputed: false,
    isOptional: false 
  });

  return isAt(stream, 'operator', '(') ? createCall(stream, member, parseArguments(stream, true)) : member;
}

function parseFunctionCall(stream: TwigTokenStream, callee: EstreeNode): EstreeNode {
  if (callee.type !== 'Identifier') {
    throw new TwigGrammarError('Function name must be an identifier.');
  }

  return createCall(stream, callee, parseArguments(stream, false));
}

function parseSubscript(stream: TwigTokenStream, object: EstreeNode): EstreeNode {
  const isSliceFromStart = isAt(stream, 'punctuation', ':');
  const from = isSliceFromStart ? undefined : parseExpression(stream);
  const isSlice = nextIf(stream, 'punctuation', ':') !== undefined;
  const length = isSlice && !isAt(stream, 'punctuation', ']') ? parseExpression(stream) : undefined;
  const closing = expect(stream, 'punctuation', ']');
  const parts = [from, length].filter((part) => part !== undefined);
  const [first] = parts;

  if (!first) {
    return object;
  }

  const last = parts.at(-1) as EstreeNode;

  const sliceBounds = {
    twigOperator: ':',
    hasSliceStart: from !== undefined,
    hasSliceLength: length !== undefined 
  };

  const property = isSlice ? createNode(stream, 'SequenceExpression', first.start, last.end, {
    expressions: parts,
    ...sliceBounds 
  }) : first;

  return createMember(stream, object, property, closing.end, {
    isComputed: true,
    isOptional: false 
  });
}

function parseArrowFunction(stream: TwigTokenStream, parameters: EstreeNode): EstreeNode {
  const isSingleVariable = parameters.type === 'Identifier';

  if (!isSingleVariable && parameters.type !== ARROW_PARAMETERS) {
    throw new TwigGrammarError(ARROW_ARGUMENT_MESSAGE);
  }

  const params = isSingleVariable ? [parameters] : (parameters['params'] as EstreeNode[]);
  const body = parseExpression(stream);

  return createNode(stream, 'ArrowFunctionExpression', outerStartOf(stream, parameters), outerEndOf(stream, body), {
    id: null,
    params,
    body,
    expression: true,
    generator: false,
    async: false 
  });
}

function parsePrefix(stream: TwigTokenStream): EstreeNode {
  const view = viewCurrentToken(stream);

  if (view.type === 'operator' && view.value === '(') {
    return parseGroup(stream);
  }

  const prefix = view.type === 'operator' ? PREFIX_OPERATORS[view.value] : undefined;

  if (!prefix) {
    return parseLiteral(stream);
  }

  const operatorToken = advance(stream);
  const argument = parseExpression(stream, prefix.operandPrecedence);
  const end = outerEndOf(stream, argument);

  if (prefix.nodeType === 'SpreadElement') {
    return createNode(stream, 'SpreadElement', operatorToken.start, end, {
      argument 
    });
  }

  return createNode(stream, 'UnaryExpression', operatorToken.start, end, {
    operator: prefix.estreeOperator,
    twigOperator: view.value,
    prefix: true,
    argument 
  });
}

function createArrowParameters(stream: TwigTokenStream, params: readonly EstreeNode[], start: number, end: number): EstreeNode {
  if (params.some((param) => param.type !== 'Identifier')) {
    throw new TwigGrammarError('A list must only contain variables.');
  }

  return createNode(stream, ARROW_PARAMETERS, start, end, {
    params 
  });
}

function parseGroup(stream: TwigTokenStream): EstreeNode {
  const opening = advance(stream);
  const expression = parseExpression(stream);
  const closing = nextIf(stream, 'punctuation', ')');

  if (closing && !isAt(stream, 'operator', '=>')) {
    stream.parenthesisedRanges.set(expression, [opening.start, closing.end]);

    return expression;
  }

  if (closing) {
    return createArrowParameters(stream, [expression], opening.start, closing.end);
  }

  if (!isAt(stream, 'punctuation', ',')) {
    expect(stream, 'punctuation', ')', 'An opened parenthesis is not properly closed');
  }

  const names = [expression];
  let listEnd = nextIf(stream, 'punctuation', ')');

  while (!listEnd) {
    expect(stream, 'punctuation', ',');
    names.push(createIdentifier(stream, expect(stream, 'name')));
    listEnd = nextIf(stream, 'punctuation', ')');
  }

  if (!isAt(stream, 'operator', '=>')) {
    throw new TwigGrammarError('A list of variables must be followed by an arrow.');
  }

  return createArrowParameters(stream, names, opening.start, listEnd.end);
}

function parseName(stream: TwigTokenStream): EstreeNode {
  const token = advance(stream);
  const literalValue = LITERAL_VALUE_BY_NAME.get(token.value);

  if (literalValue !== undefined) {
    return createNode(stream, 'Literal', token.start, token.end, {
      value: literalValue,
      raw: token.value 
    });
  }

  return createIdentifier(stream, token);
}

function parseLiteral(stream: TwigTokenStream): EstreeNode {
  const view = viewCurrentToken(stream);

  if (view.type === 'name') {
    return parseName(stream);
  }

  if (view.type === 'number') {
    return createNumberLiteral(stream, advance(stream));
  }

  if (view.type === 'string' || view.type === 'begin of string interpolation') {
    return parseStringExpression(stream);
  }

  if (view.type === 'punctuation' && view.value === '{') {
    return parseMapping(stream);
  }

  if (view.type === 'operator' && view.value === '[') {
    return parseSequence(stream);
  }

  if (view.type === 'operator' && isWholeName(view.value)) {
    return createIdentifier(stream, advance(stream));
  }

  throw new TwigGrammarError(describeUnexpectedToken(stream));
}

function parseArgument(stream: TwigTokenStream): EstreeNode {
  const value = parseExpression(stream);
  const isNamedBySetBinary = value.type === 'AssignmentExpression' && (value['left'] as EstreeNode).type === 'Identifier';

  if (isNamedBySetBinary) {
    return value;
  }

  const separator = nextIf(stream, 'operator', '=') ?? nextIf(stream, 'punctuation', ':');

  if (!separator) {
    return value;
  }

  if (value.type !== 'Identifier') {
    throw new TwigGrammarError(`A parameter name must be a string, "${twigClassOf(value)}" given.`);
  }

  const right = parseExpression(stream);

  return createNode(stream, 'AssignmentExpression', value.start, outerEndOf(stream, right), {
    operator: '=',
    left: value,
    right 
  });
}

/**
 * Reads a call's arguments as Twig's ArgumentsTrait::parseNamedArguments() does, with named arguments as assignments.
 *
 * @param stream - The block being read.
 * @param shouldReadOpening - Whether the opening parenthesis is still to be read.
 * @returns The argument nodes and the offset after the closing parenthesis.
 */
function parseArguments(stream: TwigTokenStream, shouldReadOpening: boolean): ParsedArguments {
  if (shouldReadOpening) {
    expect(stream, 'operator', '(', 'A list of arguments must begin with an opening parenthesis');
  }

  let hasSpread = false;

  const args = parseDelimitedList(stream, ')', 'Arguments must be separated by a comma', () => {
    const argument = parseArgument(stream);

    if (argument.type === 'SpreadElement') {
      hasSpread = true;
    } else if (hasSpread) {
      throw new TwigGrammarError('Normal arguments must be placed before argument unpacking.');
    }

    return argument;
  });

  const closing = expect(stream, 'punctuation', ')', 'A list of arguments must be closed by a parenthesis');

  return {
    args,
    end: closing.end 
  };
}
