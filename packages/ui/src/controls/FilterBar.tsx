import clsx from "clsx";
import type { ReactNode } from "react";
import { uiStrings } from "../host.ts";
import { useInPane } from "../layout/paneContext.ts";
import { Popover } from "./Popover.tsx";

// In a workspace pane the selects would stack three rows deep above a half-width list, so they fold into one Filters popover beside the search and the bar keeps one line
const FilterSet = ({ children }: { children: ReactNode }) => {
	const folded = useInPane();
	return (
		<div className="ds-filters-set">
			{folded ? (
				<Popover label={uiStrings().filters} trigger={uiStrings().filters}>
					<div className="ds-filters-fold">{children}</div>
				</Popover>
			) : (
				children
			)}
		</div>
	);
};

// Filters sit in one row above the table they narrow, in the order people change them. A search box always takes the left edge and pushes the filters to the right, on every screen
export const FilterBar = ({
	search,
	children,
}: {
	search?: ReactNode;
	children?: ReactNode;
}) => (
	<div
		className={clsx("ds-filters", search !== undefined && "ds-filters-search")}
		role="group"
		aria-label={uiStrings().filters}
	>
		{search}
		{children === undefined ? null : <FilterSet>{children}</FilterSet>}
	</div>
);
