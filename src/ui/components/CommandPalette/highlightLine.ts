import { normalizeIntl } from "../../../common/normalizeIntl.ts";

export type HighlightPart = {
	bold: boolean;
	text: string;
};

// Bolds the characters of line that match the search text in order, starting at searchText[startIndex]. nextIndex is how much of the search text has been used.
export const highlightLine = (
	line: string,
	searchText: string,
	startIndex: number,
) => {
	const parts: HighlightPart[] = [];
	let searchTextIndex = startIndex;
	let currentBold = false;
	let currentText = "";

	const flush = () => {
		if (currentText !== "") {
			parts.push({ bold: currentBold, text: currentText });
			currentText = "";
		}
	};

	for (const char of line) {
		if (normalizeIntl(char) === searchText[searchTextIndex]) {
			if (!currentBold) {
				// First bold character after non-bold
				flush();
				currentBold = true;
			}
			searchTextIndex += 1;
		} else if (currentBold) {
			// First non-bold character after bold
			flush();
			currentBold = false;
		}

		currentText += char;
	}

	// Handle last segment
	parts.push({ bold: currentBold, text: currentText });

	return { parts, nextIndex: searchTextIndex };
};
