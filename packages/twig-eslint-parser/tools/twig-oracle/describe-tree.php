<?php

declare(strict_types=1);

/**
 * Writes the tree Twig builds for one block as text, so that the parser's own tree can be compared with it.
 *
 * Every operator is bracketed, so `a - b - c` reads `((a - b) - c)`. test/support/describe-tree.ts writes our tree the
 * same way. Two pairs share one form: `a|b` and `a.b` both read `a["b"]`, because the parser gives them the same shape,
 * and `a is true` reads `a`, because Twig builds that test around every condition.
 */

use Twig\Environment;
use Twig\Loader\ArrayLoader;
use Twig\Node\BlockNode;
use Twig\Node\DoNode;
use Twig\Node\EmbedNode;
use Twig\Node\EmptyNode;
use Twig\Node\Expression\ArrayExpression;
use Twig\Node\Expression\ArrowFunctionExpression;
use Twig\Node\Expression\Binary\AbstractBinary;
use Twig\Node\Expression\ConstantExpression;
use Twig\Node\Expression\EmptyExpression;
use Twig\Node\Expression\FilterExpression;
use Twig\Node\Expression\FunctionExpression;
use Twig\Node\Expression\GetAttrExpression;
use Twig\Node\Expression\MacroReferenceExpression;
use Twig\Node\Expression\TempNameExpression;
use Twig\Node\Expression\Ternary\ConditionalTernary;
use Twig\Node\Expression\Test\TrueTest;
use Twig\Node\Expression\TestExpression;
use Twig\Node\Expression\Unary\AbstractUnary;
use Twig\Node\Expression\Unary\StringCastUnary;
use Twig\Node\Expression\Variable\ContextVariable;
use Twig\Node\ForNode;
use Twig\Node\IfNode;
use Twig\Node\IncludeNode;
use Twig\Node\ModuleNode;
use Twig\Node\Node;
use Twig\Node\PrintNode;
use Twig\Node\SetNode;
use Twig\Node\TextNode;
use Twig\Node\WithNode;
use Twig\Source;
use Twig\Template;
use Twig\Token;
use Twig\TokenStream;
use Twig\TwigFilter;
use Twig\TwigFunction;

const FILTERS_TWIG_REWRITES = ['default', 'nl2br', 'spaceless'];
const FUNCTIONS_TWIG_REWRITES = ['attribute', 'block', 'parent'];

// Filters and functions Twig rewrites while parsing are registered again as ordinary ones, so they stay as written.
function createTreeEnvironment(): Environment
{
    $environment = createEnvironment(['autoescape' => false, 'optimizations' => 0]);
    foreach (FILTERS_TWIG_REWRITES as $name) {
        $environment->addFilter(new TwigFilter($name, fn () => null));
    }
    foreach (FUNCTIONS_TWIG_REWRITES as $name) {
        $environment->addFunction(new TwigFunction($name, fn () => null));
    }

    return $environment;
}

// Writes a number as test/support/describe-tree.ts does: rounded as JavaScript rounds it, and `1e-5` instead of PHP's `1.0e-5`.
function describeNumber(int|float $value): string
{
    $number = (float) $value;

    return is_finite($number) ? str_replace('.0e', 'e', json_encode($number, JSON_THROW_ON_ERROR)) : 'null';
}

function describeConstant(mixed $value): string
{
    if (is_int($value) || is_float($value)) {
        return describeNumber($value);
    }

    return json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
}

function describeArgumentName(string $name): string
{
    $prefix = TempNameExpression::RESERVED_NAME_PREFIX;

    return str_starts_with($name, $prefix) ? substr($name, strlen($prefix)) : $name;
}

function describeArguments(Node $arguments): string
{
    $described = [];
    if ($arguments instanceof ArrayExpression) {
        foreach ($arguments->getKeyValuePairs() as ['key' => $key, 'value' => $value]) {
            $name = $key->hasAttribute('name') ? $key->getAttribute('name') : $key->getAttribute('value');
            $described[] = (is_string($name) ? describeArgumentName($name) . ': ' : '') . describeExpression($value);
        }

        return '(' . implode(', ', $described) . ')';
    }
    foreach ($arguments as $name => $value) {
        $described[] = (is_string($name) && !is_numeric($name) ? describeArgumentName($name) . ': ' : '') . describeExpression($value);
    }

    return '(' . implode(', ', $described) . ')';
}

function describeEntries(ArrayExpression $node): string
{
    $entries = [];
    foreach ($node->getKeyValuePairs() as ['key' => $key, 'value' => $value]) {
        $described = describeExpression($value);
        $entries[] = str_starts_with($described, '(...') ? $described : describeExpression($key) . ': ' . $described;
    }

    return '{' . implode(', ', $entries) . '}';
}

function describeNames(Node $names): string
{
    return implode(', ', array_map(fn (Node $name) => $name->getAttribute('name'), iterator_to_array($names, false)));
}

function describeTest(TestExpression $node): string
{
    $arguments = $node->hasNode('arguments') ? describeArguments($node->getNode('arguments')) : '';

    return '(' . describeExpression($node->getNode('node')) . ' is ' . $node->getAttribute('name') . $arguments . ')';
}

function describeAttribute(GetAttrExpression $node): string
{
    $arguments = $node->getAttribute('type') === Template::METHOD_CALL ? describeArguments($node->getNode('arguments')) : '';

    $optional = $node->getAttribute('null_safe') ? '?' : '';

    return describeExpression($node->getNode('node')) . $optional . '[' . describeExpression($node->getNode('attribute')) . ']' . $arguments;
}

function describeFilter(FilterExpression $node): string
{
    $arguments = $node->getNode('arguments') instanceof EmptyNode ? '' : describeArguments($node->getNode('arguments'));

    return describeExpression($node->getNode('node')) . '[' . describeConstant($node->getAttribute('name')) . ']' . $arguments;
}

function describeMacroReference(MacroReferenceExpression $node): string
{
    $name = $node->hasNode('name') ? describeExpression($node->getNode('name')) : describeConstant($node->getAttribute('name'));
    $arguments = $node->hasCallParentheses() ? describeArguments($node->getNode('arguments')) : '';

    return $node->getNode('template')->getAttribute('name') . "[$name]" . $arguments;
}

function operatorOf(AbstractBinary|AbstractUnary $node): string
{
    static $operatorByClass = null;
    if ($operatorByClass === null) {
        $operatorByClass = [];
        foreach (createTreeEnvironment()->getExpressionParsers() as $expressionParser) {
            $reflection = new ReflectionObject($expressionParser);
            while ($reflection && !$reflection->hasProperty('nodeClass')) {
                $reflection = $reflection->getParentClass();
            }
            if ($reflection) {
                $operatorByClass[$reflection->getProperty('nodeClass')->getValue($expressionParser)] = $expressionParser->getName();
            }
        }
    }

    return $operatorByClass[$node::class] ?? '=';
}

function describeExpression(Node $node): string
{
    return match (true) {
        $node instanceof EmptyExpression => '',
        $node instanceof ConstantExpression => describeConstant($node->getAttribute('value')),
        $node instanceof ContextVariable => $node->getAttribute('name'),
        $node instanceof ArrayExpression => describeEntries($node),
        $node instanceof StringCastUnary, $node instanceof TrueTest => describeExpression($node->getNode('node')),
        $node instanceof TestExpression => describeTest($node),
        $node instanceof AbstractUnary => '(' . operatorOf($node) . (ctype_alpha(operatorOf($node)) ? ' ' : '') . describeExpression($node->getNode('node')) . ')',
        $node instanceof AbstractBinary => '(' . describeExpression($node->getNode('left')) . ' ' . operatorOf($node) . ' ' . describeExpression($node->getNode('right')) . ')',
        $node instanceof ConditionalTernary => '(' . describeExpression($node->getNode('test')) . ' ? ' . describeExpression($node->getNode('left')) . ' : ' . describeExpression($node->getNode('right')) . ')',
        $node instanceof ArrowFunctionExpression => '((' . describeNames($node->getNode('names')) . ') => ' . describeExpression($node->getNode('expr')) . ')',
        $node instanceof MacroReferenceExpression => describeMacroReference($node),
        $node instanceof GetAttrExpression => describeAttribute($node),
        $node instanceof FilterExpression => describeFilter($node),
        $node instanceof FunctionExpression => $node->getAttribute('name') . describeArguments($node->getNode('arguments')),
        default => throw new UnexpectedValueException('tools/twig-oracle/describe-tree.php cannot describe ' . $node::class . ' yet.'),
    };
}

/**
 * @template T of Node
 * @param class-string<T> $class
 * @return T|null
 */
function findNode(Node $node, string $class): ?Node
{
    if ($node instanceof $class) {
        return $node;
    }
    foreach ($node as $child) {
        $found = findNode($child, $class);
        if ($found !== null) {
            return $found;
        }
    }

    return null;
}

function describeSet(SetNode $node): string
{
    $names = describeNames($node->getNode('names'));
    if ($node->getAttribute('safe')) {
        return $names;
    }

    return $names . ' = ' . implode(', ', array_map(describeExpression(...), iterator_to_array($node->getNode('values'), false)));
}

// Tells whether the template itself names a loop key, as `{% for key, value in items %}` does.
function hasLoopKey(TokenStream $stream): bool
{
    $tokensBeforeComma = 3;

    return $stream->look($tokensBeforeComma)->test(Token::PUNCTUATION_TYPE, ',');
}

function describeFor(ForNode $node, bool $hasKey): string
{
    $key = $node->getNode('key_target')->getAttribute('name');
    $value = $node->getNode('value_target')->getAttribute('name');
    $names = $hasKey ? "$key, $value" : $value;

    return $names . ' in ' . describeExpression($node->getNode('seq'));
}

function describeInclude(IncludeNode $node, Node $template): string
{
    $variables = $node->hasNode('variables') ? ' with ' . describeExpression($node->getNode('variables')) : '';

    return describeExpression($template) . $variables;
}

function describeEmbed(ModuleNode $module): string
{
    $embeddedTemplate = $module->getAttribute('embedded_templates')->getNode('0');

    return describeInclude(findNode($module, EmbedNode::class), $embeddedTemplate->getNode('parent'));
}

function describeCondition(IfNode $node, bool $isLast): string
{
    $tests = iterator_to_array($node->getNode('tests'), false);

    return describeExpression($tests[$isLast ? count($tests) - 2 : 0]);
}

// Describes what a block prints, which Twig holds as text when it is a plain string.
function describePrinted(Node $node): ?string
{
    $print = findNode($node, PrintNode::class);
    if ($print !== null) {
        return describeExpression($print->getNode('expr'));
    }
    $text = findNode($node, TextNode::class);

    return $text === null ? null : describeConstant($text->getAttribute('data'));
}

function describeWith(WithNode $node): ?string
{
    return $node->hasNode('variables') ? describeExpression($node->getNode('variables')) : null;
}

const TAGS_WITH_A_TREE = ['block', 'do', 'elseif', 'embed', 'for', 'if', 'include', 'set', 'with'];

/**
 * Describes the tree of a block Twig accepts.
 *
 * @param string $code the block, with the opening or end tag it needs to stand alone
 * @param string|null $tagName the block's tag, or null for {{ }}
 * @return string|null null when the block holds no expression, or its tag is not one of TAGS_WITH_A_TREE
 */
function describeTree(string $code, ?string $tagName): ?string
{
    static $environment = null;
    $environment ??= createTreeEnvironment();
    if ($tagName !== null && !in_array($tagName, TAGS_WITH_A_TREE, true)) {
        return null;
    }
    $source = new Source($code, 'block');
    $module = $environment->parse($environment->tokenize($source));

    return match ($tagName) {
        null => describePrinted($module),
        'block' => describePrinted(findNode($module, BlockNode::class)),
        'do' => describeExpression(findNode($module, DoNode::class)->getNode('expr')),
        'embed' => describeEmbed($module),
        'if', 'elseif' => describeCondition(findNode($module, IfNode::class), $tagName === 'elseif'),
        'for' => describeFor(findNode($module, ForNode::class), hasLoopKey($environment->tokenize($source))),
        'include' => describeInclude(findNode($module, IncludeNode::class), findNode($module, IncludeNode::class)->getNode('expr')),
        'set' => describeSet(findNode($module, SetNode::class)),
        'with' => describeWith(findNode($module, WithNode::class)),
    };
}
