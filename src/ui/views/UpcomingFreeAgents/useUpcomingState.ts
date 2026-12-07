import { useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";

export type Scope = "all" | "own";

export const SCOPES: { id: Scope; label: string }[] = [
	{ id: "all", label: copy.terms.allTeams.label },
	{ id: "own", label: copy.terms.yourTeam.label },
];

export type Filters = { pos: string; scope: Scope };

export const useUpcomingState = () => {
	const [filters, setFilters] = useViewState<Filters>("filters", {
		pos: ALL_POSITIONS,
		scope: "all",
	});
	return { filters, setFilters };
};
