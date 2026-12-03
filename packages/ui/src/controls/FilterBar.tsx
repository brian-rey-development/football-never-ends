import clsx from "clsx";
import type { ReactNode } from "react";
import { uiStrings } from "../host.ts";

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
		{children === undefined ? null : (
			<div className="ds-filters-set">{children}</div>
		)}
	</div>
);
