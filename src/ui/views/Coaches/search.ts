// A search matches every word against the text of a row, so "ohio carr" finds a coach named Carr at Ohio
export const matches = (text: string, query: string) => {
	const haystack = text.toLowerCase();
	return query
		.toLowerCase()
		.split(/\s+/)
		.filter(Boolean)
		.every((term) => haystack.includes(term));
};
