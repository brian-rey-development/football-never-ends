import { useViewState } from "@fne/ui";
import type { WatchedPlayer, WatchStatus } from "@fne/football";
import { copy } from "../../copy.ts";

export const ALL_LISTS = "all";

type Scope = "all" | WatchStatus;

const SCOPE_LABEL: Record<Scope, string> = copy.watchList.scopes;

const SCOPE_ORDER = [
	"all",
	"team",
	"freeAgent",
	"prospect",
	"college",
	"retired",
] as const;

const scopesOf = (players: WatchedPlayer[]) => {
	const present = new Set(players.map((p) => p.status));
	return SCOPE_ORDER.filter(
		(scope) => scope === "all" || present.has(scope),
	).map((scope) => ({ id: scope, label: SCOPE_LABEL[scope] }));
};

export const useWatchListState = (players: WatchedPlayer[]) => {
	const [scope, setScope] = useViewState<Scope>("scope", "all");
	const [list, setList] = useViewState("list", ALL_LISTS);
	const inList = players.filter(
		(p) => list === ALL_LISTS || String(p.list) === list,
	);
	const scopes = scopesOf(inList);
	// A scope can empty out after an unwatch or a list switch, so the table falls back to every player
	const active = scopes.some((item) => item.id === scope) ? scope : "all";
	return { list, setList, setScope, inList, scopes, active };
};

export type WatchView = ReturnType<typeof useWatchListState>;
