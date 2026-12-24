import { BINARY_OPERATORS, POSTFIX_OPERATORS, PRECEDENCE_BY_OTHER_INFIX_OPERATOR, PREFIX_OPERATORS, TERNARY_PRECEDENCE, TEST_PRECEDENCE } from './operators.js';
import { parseMapping, parseSequence, parseStringExpression } from './literal-grammar.js';
import { CORE_TESTS } from './syntax.js';
import {
  consumeToken,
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

type InfixOperator = {
  readonly operator: string;
  readonly precedence: number;
};

type AttributeName = {
  readonly property: EstreeNode;
  readonly isComputed: boolean;
  readonly end: number;
};

const ARROW_PARAMETERS = 'TwigArrowParameters';
const ARROW_ARGUMENT_MESSAGE = 'The arrow function argument must be a list of variables or a single variable.';
const LITERAL_VALUE_BY_NAME: ReadonlyMap<string, boolean | null> = new Map([['true', true], ['TRUE', true], ['false', false], ['FALSE', false], ['none', null], ['NONE', null], ['null', null], ['NULL', null]]);

function findInfixOperator(stream: TwigTokenStream): InfixOperator | undefined {
  const view = viewCurrentToken(stream);

  if (view.type !== 'operator') {
    return undefined;
  }

  const precedence = BINARY_OPERATORS[view.value]?.precedence ?? PRECEDENCE_BY_OTHER_INFIX_OPERATOR[view.value];

  if (precedence === undefined) {
    return undefined;
  }

  return {
    operator: view.value,
    precedence,
  };
}

/**
 * Reads an expression as Twig's Parser::parseExpression() does: a prefix or literal, then every infix operator that
 * binds at least as tightly as the precedence given.
 *
 * @param stream - The block being read.
 * @param minimumPrecedence - The lowest precedence an infix operator needs to be taken into this expression.
 * @returns The expression's ESTree node.
 */
export function parseExpression(stream: TwigTokenStream, minimumPrecedence = 0): EstreeNode {
  let expression = parsePrefix(stream);
  let isOptionalChain = false;
  let infix = findInfixOperator(stream);

  while (infix && infix.precedence >= minimumPrecedence) {
    if (isOptionalChain && !POSTFIX_OPERATORS.has(infix.operator)) {
      expression = createNode(stream, 'ChainExpression', expression.start, expression.end, {
        expression,
      });

      isOptionalChain = false;
    }

    consumeToken(stream);
    isOptionalChain ||= infix.operator === '?.';
    expression = parseInfix(stream, expression, infix.operator);
    infix = findInfixOperator(stream);
  }

  if (expression.type === ARROW_PARAMETERS) {
    throw new TwigGrammarError(ARROW_ARGUMENT_MESSAGE);
  }

  if (!isOptionalChain) {
    return expression;
  }

  return createNode(stream, 'ChainExpression', expression.start, expression.end, {
    expression,
  });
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

function isAssignable(target: EstreeNode): boolean {
  return target.type === 'Identifier' || target.type === 'ArrayExpression' || target.type === 'ObjectExpression';
}

function toPattern(target: EstreeNode): EstreeNode {
  if (target.type === 'ArrayExpression') {
    const elementTargets = target['elements'] as (EstreeNode | null)[];
    const elements = elementTargets.map((element) => element && toPattern(element));

    return {
      ...target,
      type: 'ArrayPattern',
      elements,
    };
  }

  if (target.type === 'ObjectExpression') {
    const propertyTargets = target['properties'] as EstreeNode[];
    const properties = propertyTargets.map(toPropertyPattern);

    return {
      ...target,
      type: 'ObjectPattern',
      properties,
    };
  }

  return target;
}

function toPropertyPattern(property: EstreeNode): EstreeNode {
  if (property.type !== 'Property') {
    return property;
  }

  const value = toPattern(property['value'] as EstreeNode);

  return {
    ...property,
    value,
  };
}

function parseBinary(stream: TwigTokenStream, left: EstreeNode, twigOperator: string): EstreeNode {
  const operator = BINARY_OPERATORS[twigOperator] as BinaryOperator;

  if (operator.nodeType === 'AssignmentExpression' && !isAssignable(left)) {
    throw new TwigGrammarError('Only variables can be assigned.');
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

  const takesBareArgument = CORE_TESTS.get(testName)?.hasOneMandatoryArgument;

  if (!takesBareArgument) {
    return undefined;
  }

  const argument = parseExpression(stream, TEST_PRECEDENCE);
  const end = outerEndOf(stream, argument);

  return {
    args: [argument],
    end,
  };
}

function readSecondWordOfTest(stream: TwigTokenStream, firstWord: TwigToken): TwigToken | undefined {
  if (!isAt(stream, 'name')) {
    return undefined;
  }

  const testName = `${firstWord.value} ${currentToken(stream).value}`;

  if (!CORE_TESTS.has(testName)) {
    throw new TwigGrammarError(`Unknown "${testName}" test.`);
  }

  return consumeToken(stream);
}

function parseTest(stream: TwigTokenStream, subject: EstreeNode, twigOperator: 'is' | 'is not'): EstreeNode {
  const firstWord = expect(stream, 'name');
  const secondWord = readSecondWordOfTest(stream, firstWord);
  const testName = secondWord ? `${firstWord.value} ${secondWord.value}` : firstWord.value;
  const callee = createIdentifier(stream, firstWord);
  const testArguments = parseTestArguments(stream, testName);
  let test = callee;

  if (testArguments) {
    test = createNode(stream, 'CallExpression', outerStartOf(stream, callee), testArguments.end, {
      callee,
      arguments: testArguments.args,
      optional: false,
    });
  }

  const end = testArguments?.end ?? (secondWord ?? firstWord).end;

  return createNode(stream, 'BinaryExpression', outerStartOf(stream, subject), end, {
    operator: twigOperator === 'is' ? '==' : '!=',
    twigOperator,
    twigTest: testName,
    left: subject,
    right: test,
  });
}

function parseAttributeName(stream: TwigTokenStream): AttributeName {
  if (nextIf(stream, 'operator', '(')) {
    const property = parseExpression(stream);
    const closing = expect(stream, 'punctuation', ')');

    return {
      property,
      isComputed: true,
      end: closing.end,
    };
  }

  const view = viewCurrentToken(stream);
  const isNameOrNumber = view.type === 'name' || view.type === 'number';
  const isOperatorSpelledLikeAName = view.type === 'operator' && startsWithName(view.value);

  if (!isNameOrNumber && !isOperatorSpelledLikeAName) {
    throw new TwigGrammarError(`Expected name or number, got value "${view.value}" of type "${view.type}".`);
  }

  const token = consumeToken(stream);

  if (view.type === 'number') {
    return {
      property: createNumberLiteral(stream, token),
      isComputed: true,
      end: token.end,
    };
  }

  return {
    property: createIdentifier(stream, token),
    isComputed: false,
    end: token.end,
  };
}

function parseCall(stream: TwigTokenStream, callee: EstreeNode, shouldReadOpening: boolean): EstreeNode {
  const { args, end } = parseArguments(stream, shouldReadOpening);

  return createNode(stream, 'CallExpression', outerStartOf(stream, callee), end, {
    callee,
    arguments: args,
    optional: false,
  });
}

function parseFunctionCall(stream: TwigTokenStream, callee: EstreeNode): EstreeNode {
  if (callee.type !== 'Identifier') {
    throw new TwigGrammarError('Function name must be an identifier.');
  }

  return parseCall(stream, callee, false);
}

function parseCallIfOpened(stream: TwigTokenStream, callee: EstreeNode): EstreeNode {
  if (!isAt(stream, 'operator', '(')) {
    return callee;
  }

  return parseCall(stream, callee, true);
}

function parseAttribute(stream: TwigTokenStream, object: EstreeNode, isOptional: boolean): EstreeNode {
  const { property, isComputed, end } = parseAttributeName(stream);

  const member = createNode(stream, 'MemberExpression', outerStartOf(stream, object), end, {
    object,
    property,
    computed: isComputed,
    optional: isOptional,
  });

  return parseCallIfOpened(stream, member);
}

function parseFilter(stream: TwigTokenStream, subject: EstreeNode): EstreeNode {
  const property = createIdentifier(stream, expect(stream, 'name'));

  const member = createNode(stream, 'MemberExpression', outerStartOf(stream, subject), property.end, {
    object: subject,
    property,
    computed: false,
    optional: false,
  });

  return parseCallIfOpened(stream, member);
}

function parseSubscript(stream: TwigTokenStream, object: EstreeNode): EstreeNode {
  const from = isAt(stream, 'punctuation', ':') ? undefined : parseExpression(stream);
  const colon = nextIf(stream, 'punctuation', ':');
  const length = colon && !isAt(stream, 'punctuation', ']') ? parseExpression(stream) : undefined;
  const closing = expect(stream, 'punctuation', ']');
  let property = from;

  if (colon) {
    const { start } = from ?? length ?? colon;
    const { end } = length ?? from ?? colon;

    property = createNode(stream, 'SequenceExpression', start, end, {
      expressions: [from, length].filter((bound) => bound !== undefined),
      twigOperator: ':',
      hasSliceStart: from !== undefined,
      hasSliceLength: length !== undefined,
    });
  }

  return createNode(stream, 'MemberExpression', outerStartOf(stream, object), closing.end, {
    object,
    property,
    computed: true,
    optional: false,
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

  const operatorToken = consumeToken(stream);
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

function createArrowParameters(
  stream: TwigTokenStream,
  params: readonly EstreeNode[],
  start: number,
  end: number,
): EstreeNode {
  if (params.some((param) => param.type !== 'Identifier')) {
    throw new TwigGrammarError('A list must only contain variables.');
  }

  return createNode(stream, ARROW_PARAMETERS, start, end, {
    params 
  });
}

function parseGroup(stream: TwigTokenStream): EstreeNode {
  const opening = consumeToken(stream);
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
  const token = consumeToken(stream);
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
    return createNumberLiteral(stream, consumeToken(stream));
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
    return createIdentifier(stream, consumeToken(stream));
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
    throw new TwigGrammarError('An argument name must be a plain name.');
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

  const args = parseDelimitedList(stream, ')', 'Arguments must be separated by a comma', () => parseArgument(stream));
  const closing = expect(stream, 'punctuation', ')', 'A list of arguments must be closed by a parenthesis');

  return {
    args,
    end: closing.end 
  };
}
