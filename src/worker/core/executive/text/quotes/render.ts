const ALTERNATION = /\[([^[\]]*)]/g;
const KEEP_CASE =
	/^(?:{(?!He}|His})|I\b|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/;
export const SUBJECT_START =
	/^(?:{|(?:i|i'm|i'd|i'll|i've|we|we're|we'll|we've|we'd|our|the|that|that's|this|these|those|it|it's|they|they're|they'll|there|there's|you|you're|nobody|nobody's|everybody|everybody's|somebody|a|an|every|some|my|people|players|picks|good|if|when)\b)/i;

export const expandAlternations = (text: string, rng: () => number) =>
	text.replace(ALTERNATION, (_, body: string) => {
		const options = body.split("|");
		return options[Math.floor(rng() * options.length)]!;
	});

export const lowerFirst = (template: string) => {
	if (KEEP_CASE.test(template)) {
		return template;
	}
	if (template.startsWith("{")) {
		return `{${template[1]!.toLowerCase()}${template.slice(2)}`;
	}
	return template[0]!.toLowerCase() + template.slice(1);
};

export const wordCount = (text: string) =>
	text.split(/\s+/).filter(Boolean).length;
