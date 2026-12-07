import { Text } from "../text/Text.tsx";
import { fill, uiStrings } from "../host.ts";
import { useId } from "react";
import { Button } from "./Controls.tsx";
import { Icon } from "../text/Icon.tsx";
import { useViewState } from "../state/viewState.ts";

type PagerProps = {
	page: number;
	pages: number;
	from: number;
	to: number;
	total: number;
	unit?: string;
	go: (page: number) => void;
};

// The range on the left and the page arrows on the right, as compact as the rows above them
const Pager = ({ page, pages, from, to, total, unit, go }: PagerProps) => {
	const PAGER = uiStrings().pager;
	return (
		<nav className="ds-pager" aria-label={PAGER.label}>
			<Text tone="muted">
				{fill(PAGER.range, { from, to, total })}
				{unit ? ` ${unit}` : ""}
			</Text>
			<span className="ds-pager-steps">
				<Button
					variant="quiet"
					aria-label={PAGER.previous}
					disabled={page === 0}
					reason={PAGER.atFirst}
					onClick={() => go(page - 1)}
				>
					<Icon name="chevronLeft" />
				</Button>
				<span className="ds-pager-page">
					{fill(PAGER.page, { page: page + 1, pages })}
				</span>
				<Button
					variant="quiet"
					aria-label={PAGER.next}
					disabled={page === pages - 1}
					reason={PAGER.atLast}
					onClick={() => go(page + 1)}
				>
					<Icon name="chevronRight" />
				</Button>
			</span>
		</nav>
	);
};

type PageState = { page: number; total: number; resetKey: string };

// Long lists show one page at a time, and a unit such as "players" ends the range, as in "1–25 of 53 players". A new filter changes the count, which starts again from the first page. A filter that can keep the same count passes its value as resetKey. The page survives leaving the screen and coming back; name tells two lists of one screen apart
export const usePages = <Item,>(
	items: readonly Item[],
	pageSize: number,
	resetKey = "",
	name?: string,
	unit?: string,
) => {
	const id = useId();
	const [state, setState] = useViewState<PageState>(`page:${name ?? id}`, {
		page: 0,
		total: items.length,
		resetKey,
	});
	const total = items.length;
	const pages = Math.max(1, Math.ceil(total / pageSize));
	const unchanged = state.total === total && state.resetKey === resetKey;
	const page = unchanged ? Math.min(state.page, pages - 1) : 0;
	const start = page * pageSize;
	const go = (next: number) => setState({ page: next, total, resetKey });
	return {
		shown: items.slice(start, start + pageSize),
		pager:
			pages > 1 ? (
				<Pager
					page={page}
					pages={pages}
					from={start + 1}
					to={Math.min(total, start + pageSize)}
					total={total}
					unit={unit}
					go={go}
				/>
			) : null,
	};
};
