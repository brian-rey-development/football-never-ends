import { useViewState } from "@fne/ui";
import { ALL_POSITIONS, type RosterTab } from "./model.ts";

export type Layout = "grouped" | "list";

// Everything the GM sets on this screen survives opening a player and coming back
export const useRosterState = () => {
	const [tab, setTab] = useViewState<RosterTab>("tab", "overview");
	const [query, setQuery] = useViewState("query", "");
	const [pos, setPos] = useViewState("pos", ALL_POSITIONS);
	const [layout, setLayout] = useViewState<Layout>("layout", "list");
	const [open, setOpen] = useViewState<number | undefined>("open", undefined);
	return {
		tab,
		setTab,
		filters: { query, pos },
		setQuery,
		setPos,
		layout,
		setLayout,
		open,
		setOpen,
	};
};

export type RosterState = ReturnType<typeof useRosterState>;
