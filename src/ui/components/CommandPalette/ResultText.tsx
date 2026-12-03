import { Fragment, type ReactNode } from "react";
import { highlightLine, type HighlightPart } from "./highlightLine.ts";

const HighlightedLine = ({ parts }: { parts: HighlightPart[] }) => (
	<>
		{parts.map((part, i) => {
			if (part.bold) {
				return (
					<span className="highlight-leader" key={i}>
						{part.text}
					</span>
				);
			}

			return <Fragment key={i}>{part.text}</Fragment>;
		})}
	</>
);

const highlightLines = (textArray: string[], searchText: string) => {
	if (searchText === "") {
		return textArray;
	}

	let searchTextIndex = 0;
	return textArray.map((line): ReactNode => {
		if (searchTextIndex === searchText.length) {
			return line;
		}

		const { parts, nextIndex } = highlightLine(
			line,
			searchText,
			searchTextIndex,
		);
		searchTextIndex = nextIndex;
		return <HighlightedLine parts={parts} />;
	});
};

export const ResultText = ({
	categoryPrefix,
	prefix,
	searchText,
	text,
}: {
	categoryPrefix: string | undefined;
	prefix: ReactNode | undefined;
	searchText: string;
	text: string | string[];
}) => {
	const textArray = Array.isArray(text) ? [...text] : [text];

	if (categoryPrefix) {
		textArray[0] = `${categoryPrefix} > ${textArray[0]}`;
	}

	return (
		<div className="text-truncate" style={{ minWidth: 0 }}>
			{prefix}
			{highlightLines(textArray, searchText).map((line, i) => {
				return (
					<Fragment key={i}>
						{i > 0 ? <br /> : null}
						{line}
					</Fragment>
				);
			})}
		</div>
	);
};
