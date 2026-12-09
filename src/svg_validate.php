<?php

declare(strict_types=1);

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';
const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace';
const XMLNS_NAMESPACE = 'http://www.w3.org/2000/xmlns/';
const SVG_MAX_BYTES = 500 * 1024;
const SVG_ELEMENTS = [
    'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan',
    'defs', 'linearGradient', 'stop', 'clipPath', 'title', 'desc', 'style',
];
const SVG_ATTRIBUTES = [
    'xmlns', 'viewBox', 'preserveAspectRatio', 'transform', 'fill', 'fill-opacity', 'fill-rule', 'clip-rule',
    'stroke', 'opacity', 'role', 'id', 'class', 'offset', 'stop-color', 'stop-opacity', 'clip-path',
    'text-anchor', 'dominant-baseline', 'letter-spacing', 'x', 'y', 'dx', 'dy', 'width', 'height',
    'rx', 'ry', 'r', 'cx', 'cy', 'd', 'points', 'x1', 'y1', 'x2', 'y2', 'href',
    'gradientUnits', 'gradientTransform', 'clipPathUnits', 'version',
];
const SVG_ATTRIBUTE_PREFIXES = ['stroke-', 'font-', 'aria-'];
const SVG_ALLOWED_NAMESPACES = [SVG_NAMESPACE, XLINK_NAMESPACE, XML_NAMESPACE];
const SVG_CLASS_PATTERN = '/^[a-z0-9 _-]+$/D';
const SVG_ID_PATTERN = '/^[A-Za-z0-9_.-]+$/D';
const SVG_HREF_PATTERN = '/^#[A-Za-z0-9_.-]+$/D';
const SVG_STYLE_PATTERN = '/^[\sa-zA-Z0-9#.,:;{}()%>*_-]*$/D';
const SVG_STYLE_MEDIA = '@media (prefers-color-scheme: dark)';
const SVG_STYLE_FORBIDDEN_WORDS = ['url', 'import', 'expression'];
const SVG_MAX_PROBLEMS = 50;

/** @return list<array> Erreurs de validation d'un SVG (liste vide si sain). */
function validate_svg(string $content, string $file): array
{
    $problems = svg_byte_problems($content);
    if ($problems === []) {
        $parsed = parse_svg_document($content);
        $problems = $parsed['dom'] === null ? $parsed['problems'] : svg_dom_problems($parsed['dom']);
    }

    return errors_from_reasons($file, 'contenu SVG', array_values(array_unique($problems)));
}

/** @return list<string> */
function svg_byte_problems(string $content): array
{
    $problems = [];
    if (trim($content) === '') {
        return ['fichier vide'];
    }
    if (strlen($content) > SVG_MAX_BYTES) {
        $problems[] = sprintf('fichier trop volumineux (maximum %d Ko)', intdiv(SVG_MAX_BYTES, 1024));
    }
    if (preg_match('/^(?:\xEF\xBB\xBF|\xFF\xFE|\xFE\xFF)/', $content) === 1) {
        $problems[] = 'BOM interdit (UTF-8 sans BOM exigé)';
    }
    if (!mb_check_encoding($content, 'UTF-8') || str_contains($content, "\0")) {
        $problems[] = 'encodage non UTF-8 (UTF-16 ou octets invalides)';
    }
    if (preg_match('/<!\s*(?:DOCTYPE|ENTITY)/i', $content) === 1) {
        $problems[] = 'DOCTYPE et ENTITY interdits';
    }

    return $problems;
}

/** @return array{dom: ?DOMDocument, problems: list<string>} */
function parse_svg_document(string $content): array
{
    $previous = libxml_use_internal_errors(true);
    libxml_clear_errors();
    try {
        $dom = new DOMDocument();
        $loaded = $dom->loadXML($content, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        $messages = array_map(static fn(LibXMLError $error): string => trim($error->message), libxml_get_errors());
    } finally {
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
    }
    if ($loaded === false || $dom->documentElement === null) {
        return ['dom' => null, 'problems' => ['XML mal formé : ' . ($messages[0] ?? 'document illisible')]];
    }

    return ['dom' => $dom, 'problems' => []];
}

/** @return list<string> */
function svg_dom_problems(DOMDocument $dom): array
{
    $root = $dom->documentElement;
    $problems = [];
    if ($dom->doctype !== null) {
        $problems[] = 'DOCTYPE et ENTITY interdits';
    }
    if ($dom->xmlEncoding !== null && strtoupper($dom->xmlEncoding) !== 'UTF-8') {
        $problems[] = "encodage déclaré « {$dom->xmlEncoding} » refusé (UTF-8 exigé)";
    }
    if ($root->namespaceURI !== SVG_NAMESPACE || $root->localName !== 'svg') {
        $problems[] = 'la racine doit être <svg> dans l\'espace de noms SVG';
    }
    if ($dom->getElementsByTagNameNS(SVG_NAMESPACE, 'style')->length > 1) {
        $problems[] = 'un seul élément <style> est admis';
    }

    $problems = [...$problems, ...svg_namespace_problems($dom)];
    svg_collect_children_problems($dom, $problems);

    return array_slice($problems, 0, SVG_MAX_PROBLEMS);
}

/** @return list<string> */
function svg_namespace_problems(DOMDocument $dom): array
{
    $problems = [];
    foreach ((new DOMXPath($dom))->query('//namespace::*') ?: [] as $node) {
        if (!in_array($node->nodeValue, SVG_ALLOWED_NAMESPACES, true)) {
            $problems[] = "espace de noms interdit « {$node->nodeValue} »";
        }
        if (count($problems) >= SVG_MAX_PROBLEMS) {
            break;
        }
    }

    return $problems;
}

/**
 * Parcourt les descendants de $node et ajoute les problèmes à $problems, sur place (pas de copie
 * du tableau à chaque nœud) ; s'arrête dès que SVG_MAX_PROBLEMS sont réunis.
 *
 * @param list<string> $problems
 */
function svg_collect_children_problems(DOMNode $node, array &$problems): void
{
    foreach ($node->childNodes as $child) {
        if (count($problems) >= SVG_MAX_PROBLEMS) {
            return;
        }
        match ($child->nodeType) {
            XML_ELEMENT_NODE => svg_collect_element_problems($child, $problems),
            XML_TEXT_NODE, XML_CDATA_SECTION_NODE, XML_COMMENT_NODE => null,
            default => $problems[] = "nœud interdit (type {$child->nodeType}, instruction de traitement ou entité)",
        };
    }
}

/** @param list<string> $problems */
function svg_collect_element_problems(DOMElement $element, array &$problems): void
{
    foreach (svg_element_problems($element) as $problem) {
        $problems[] = $problem;
    }
    svg_collect_children_problems($element, $problems);
}

/** @return list<string> */
function svg_element_problems(DOMElement $element): array
{
    $problems = [];
    if ($element->namespaceURI !== SVG_NAMESPACE) {
        $problems[] = "élément <{$element->nodeName}> hors de l'espace de noms SVG";
    } elseif (!in_array($element->localName, SVG_ELEMENTS, true)) {
        $problems[] = "élément <{$element->localName}> interdit";
    } elseif ($element->localName === 'style') {
        $problems = svg_style_problems($element->textContent);
    }
    foreach ($element->attributes as $attribute) {
        foreach (svg_attribute_problems($attribute) as $problem) {
            $problems[] = $problem;
        }
        if (count($problems) >= SVG_MAX_PROBLEMS) {
            break;
        }
    }

    return $problems;
}

/** @return list<string> */
function svg_style_problems(string $css): array
{
    $problems = [];
    if (preg_match(SVG_STYLE_PATTERN, str_replace(SVG_STYLE_MEDIA, '', $css)) !== 1) {
        $problems[] = '<style> : caractères interdits (guillemets, antislash, &, @ autre que « ' . SVG_STYLE_MEDIA . ' »)';
    }
    foreach (SVG_STYLE_FORBIDDEN_WORDS as $word) {
        if (stripos($css, $word) !== false) {
            $problems[] = "<style> : « {$word} » interdit";
        }
    }

    return $problems;
}

/** Nom d'attribut vérifiable, ou null si l'espace de noms de l'attribut est interdit. */
function svg_attribute_name(DOMAttr $attribute): ?string
{
    return match (true) {
        $attribute->namespaceURI === null => $attribute->nodeName,
        $attribute->namespaceURI === XMLNS_NAMESPACE => 'xmlns',
        $attribute->namespaceURI === XLINK_NAMESPACE && $attribute->localName === 'href' => 'href',
        default => null,
    };
}

function is_allowed_svg_attribute(string $name): bool
{
    if (in_array($name, SVG_ATTRIBUTES, true)) {
        return true;
    }
    foreach (SVG_ATTRIBUTE_PREFIXES as $prefix) {
        if (str_starts_with($name, $prefix)) {
            return true;
        }
    }

    return false;
}

/** @return list<string> */
function svg_attribute_problems(DOMAttr $attribute): array
{
    $name = svg_attribute_name($attribute);
    if ($name === null) {
        return ["attribut « {$attribute->nodeName} » interdit (espace de noms)"];
    }
    if (str_starts_with(strtolower($name), 'on')) {
        return ["attribut d'événement interdit « {$name} »"];
    }
    if (!is_allowed_svg_attribute($name)) {
        return ["attribut « {$name} » non autorisé"];
    }

    return svg_value_problems($name, $attribute->value);
}

/** @return list<string> */
function svg_value_problems(string $name, string $value): array
{
    $problems = [];
    if (str_contains($value, '&') || str_contains($value, '\\')) {
        $problems[] = "attribut « {$name} » : « & » et antislash interdits";
    }
    if (str_contains(strtolower(preg_replace('/[\x00-\x20\x7f]+/', '', $value) ?? ''), 'javascript:')) {
        $problems[] = "attribut « {$name} » : « javascript: » interdit";
    }
    $withoutLocalRefs = preg_replace('/url\(#[A-Za-z0-9_.-]+\)/i', '', $value) ?? $value;
    if (stripos($withoutLocalRefs, 'url(') !== false) {
        $problems[] = "attribut « {$name} » : url() n'est admis que sous la forme url(#id)";
    }
    $pattern = ['class' => SVG_CLASS_PATTERN, 'id' => SVG_ID_PATTERN, 'href' => SVG_HREF_PATTERN][$name] ?? null;
    if ($pattern !== null && preg_match($pattern, $value) !== 1) {
        $problems[] = "attribut « {$name} » : valeur « {$value} » refusée (class : [a-z0-9 _-], href : #fragment seulement)";
    }

    return $problems;
}

/** Rapport largeur/hauteur du viewBox d'un SVG, null s'il est absent ou invalide. */
function svg_aspect_ratio(string $content): ?float
{
    $parsed = parse_svg_document($content);
    if ($parsed['dom'] === null) {
        return null;
    }
    $parts = preg_split('/[\s,]+/', trim($parsed['dom']->documentElement->getAttribute('viewBox')), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    if (count($parts) !== 4 || !is_numeric($parts[2]) || !is_numeric($parts[3]) || (float) $parts[3] <= 0 || (float) $parts[2] <= 0) {
        return null;
    }

    return (float) $parts[2] / (float) $parts[3];
}
