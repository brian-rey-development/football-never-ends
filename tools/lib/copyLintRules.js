// Selectors for inline user-visible strings, applied to src/ui and packages/ui/src by eslint.config.js. Plain JS so the config can import it.
export const COPY_MESSAGE =
	"Screen copy lives in src/ui/copy.json (docs/ux-writing.md). Read it through the copy catalog instead of writing the text here.";

const COPY_PROPS =
	"label|title|tip|note|placeholder|aria-label|aria-description|alt|tooltip|caption";
const PROP = `JSXAttribute[name.name=/^(${COPY_PROPS})$/]`;
// Digits and the symbols that read the same in every language are not copy
const NOT_LANGUAGE_FREE = String.raw`[value=/[^\d\s#%·×–]/]`;
const HAS_LETTER = String.raw`[value=/\p{L}/u]`;
const CHILD = "JSXElement > JSXExpressionContainer";
const BRANCH = ":matches(ConditionalExpression, LogicalExpression)";
// Text inside code is an identifier or a literal the user types, which no locale translates
const PROSE_ELEMENT =
	"JSXElement:not([openingElement.name.name=/^(code|kbd|pre)$/])";
const WORDS_IN_TEMPLATE = String.raw`TemplateElement[value.cooked=/\p{L}/u]`;

const selectors = [
	`${PROP} > Literal${NOT_LANGUAGE_FREE}`,
	`${PROP} > JSXExpressionContainer > Literal${NOT_LANGUAGE_FREE}`,
	`${PROP} > JSXExpressionContainer > ${BRANCH} > Literal${NOT_LANGUAGE_FREE}`,
	`${PROP} > JSXExpressionContainer > TemplateLiteral > ${WORDS_IN_TEMPLATE}`,
	`Property[key.name=/^(${COPY_PROPS})$/] > Literal.value${NOT_LANGUAGE_FREE}`,
	`Property[key.value=/^(${COPY_PROPS})$/] > Literal.value${NOT_LANGUAGE_FREE}`,
	`${PROSE_ELEMENT} > JSXText${HAS_LETTER}`,
	`JSXFragment > JSXText${HAS_LETTER}`,
	`${CHILD} > Literal${HAS_LETTER}`,
	`${CHILD} > ${BRANCH} > Literal${HAS_LETTER}`,
	`${CHILD} > TemplateLiteral > ${WORDS_IN_TEMPLATE}`,
];

export const inlineCopy = selectors.map((selector) => ({
	selector,
	message: COPY_MESSAGE,
}));
