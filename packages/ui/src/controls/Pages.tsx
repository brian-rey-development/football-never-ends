import { Text } from "../text/Text.tsx";
import { fill, uiStrings } from "../host.ts";
import { useState } from "react";
import { Button } from "./Controls.tsx";
import { Cluster } from "../layout/Layout.tsx";

type PagerProps = {
	page: number;
	pages: number;
	from: number;
	to: number;
	total: number;
	go: (page: number) => void;
};

const Pager = ({ page, pages, from, to, total, go }: PagerProps) => {
	const PAGER = uiStrings().pager;
	return (
		<nav aria-label={PAGER.label}>
			<Cluster spread>
				<Text tone="muted">{fill(PAGER.range, { from, to, total })}</Text>
				<Cluster>
					<Button disabled={page === 0} onClick={() => go(page - 1)}>
						{PAGER.previous}
					</Button>
					<span>{fill(PAGER.page, { page: page + 1, pages })}</span>
					<Button disabled={page === pages - 1} onClick={() => go(page + 1)}>
						{PAGER.next}
					</Button>
				</Cluster>
			</Cluster>
		</nav>
	);
};

// Long lists show one page at a time. A new filter changes the count, which starts again from the first page. A filter that can keep the same count passes its value as resetKey
export const usePages = <Item,>(
	items: readonly Item[],
	pageSize: number,
	resetKey = "",
) => {
	const [state, setState] = useState({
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
					go={go}
				/>
			) : null,
	};
};
