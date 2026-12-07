import clsx from "clsx";
import {
	memo,
	useEffect,
	useMemo,
	useRef,
	type ReactNode,
	type RefObject,
} from "react";
import { normalizeIntl } from "../../../common/normalizeIntl.ts";
import { Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import { ResultText } from "./ResultText.tsx";
import type { ResultGroup } from "./types.ts";

const ACTIVE_CLASS = "palette-item-active";

const useScrollActiveIntoView = (
	wrapperRef: RefObject<HTMLDivElement | null>,
	activeIndex: number | undefined,
	resultsGrouped: ResultGroup[],
) => {
	// Keep active element in viewport
	useEffect(() => {
		if (activeIndex !== undefined && wrapperRef.current) {
			const activeElement = wrapperRef.current.querySelector(
				`.${ACTIVE_CLASS}`,
			);
			if (activeElement) {
				activeElement.scrollIntoView({
					block: "nearest",
				});
			}
		}
	}, [wrapperRef, activeIndex, resultsGrouped]);
};

// This is needed in addition to the memo of SearchResults because the activeIndex prop changes sometimes (such as when typing the first character, or when using up/down arrows), but we don't need to re-highlight the results just because activeIndex changed
const useHighlightedResults = (
	resultsGrouped: ResultGroup[],
	searchText: string,
	collapseGroups: boolean,
) =>
	useMemo(() => {
		const normalizedSearchText = normalizeIntl(searchText.replaceAll(" ", ""));

		return resultsGrouped.flatMap(({ results }) =>
			results.map((result) => {
				const categoryPrefix =
					collapseGroups && result.category && !result.hideCollapsedCategory
						? result.category
						: undefined;

				return (
					<ResultText
						categoryPrefix={categoryPrefix}
						prefix={result.prefix}
						searchText={normalizedSearchText}
						text={result.text}
					/>
				);
			}),
		);
	}, [collapseGroups, resultsGrouped, searchText]);

const getStartIndexes = (resultsGrouped: ResultGroup[]) => {
	let total = 0;
	return resultsGrouped.map(({ results }) => {
		const start = total;
		total += results.length;
		return start;
	});
};

const ResultRows = ({
	activeIndex,
	highlightedResults,
	results,
	startIndex,
}: {
	activeIndex: number | undefined;
	highlightedResults: ReactNode[];
	results: ResultGroup["results"];
	startIndex: number;
}) => (
	<div className="palette-list">
		{results.map((result, j) => {
			const index = startIndex + j;
			const active = activeIndex === index;

			return (
				<a
					key={j}
					{...result.anchorProps}
					className={clsx("palette-item", active && ACTIVE_CLASS)}
				>
					{highlightedResults[index]}

					{active ? (
						<div className="palette-select-hint">
							{copy.commandPalette.select}
						</div>
					) : null}
				</a>
			);
		})}
	</div>
);

const GroupHeader = ({ category }: { category: string }) => (
	<div className="palette-group-head">
		<Text tone="muted" className="palette-group-title">
			{category}
		</Text>
	</div>
);

// memo is so it doesn't render twice when searching (once as searchTextInput state updates before resultsGrouped/searchText updates)
export const SearchResults = memo(
	({
		activeIndex,
		resultsGrouped,
		searchText,
	}: {
		activeIndex: number | undefined;
		resultsGrouped: ResultGroup[];
		searchText: string;
	}) => {
		const wrapperRef = useRef<HTMLDivElement | null>(null);

		const collapseGroups = searchText !== "";

		useScrollActiveIntoView(wrapperRef, activeIndex, resultsGrouped);

		const highlightedResults = useHighlightedResults(
			resultsGrouped,
			searchText,
			collapseGroups,
		);

		const startIndexes = getStartIndexes(resultsGrouped);
		return (
			<div ref={wrapperRef}>
				{resultsGrouped.map(({ category, results }, i) => {
					return (
						<div key={category ?? i} className="palette-group">
							{!collapseGroups && category ? (
								<GroupHeader category={category} />
							) : null}
							<ResultRows
								activeIndex={activeIndex}
								highlightedResults={highlightedResults}
								results={results}
								startIndex={startIndexes[i]!}
							/>
						</div>
					);
				})}
			</div>
		);
	},
);
