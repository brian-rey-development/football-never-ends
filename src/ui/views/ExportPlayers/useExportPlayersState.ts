import { useState } from "react";
import { useViewState } from "@fne/ui";
import { exportPlayers } from "../../util/exportPlayers.ts";
import {
	INITIAL_FILTERS,
	matchesFilters,
	withPids,
	withoutPids,
	type Entry,
	type PlayerRow,
} from "./model.ts";

type Pids = ReadonlySet<number>;

// Which players are ticked on each list, what has been added to the export, and the export itself
export const useExportPlayersState = (
	players: readonly PlayerRow[],
	season: number,
) => {
	const [filters, setFilters] = useViewState("filters", INITIAL_FILTERS);
	const [selected, setSelected] = useState<Entry[]>([]);
	const [ticked, setTicked] = useState<Pids>(new Set());
	const [tickedChosen, setTickedChosen] = useState<Pids>(new Set());
	const [exporting, setExporting] = useState(false);
	const [error, setError] = useState<string | undefined>();

	// Another season lists other players, so ticks on the old list no longer mean anything
	const [shownSeason, setShownSeason] = useState(season);
	if (shownSeason !== season) {
		setShownSeason(season);
		setTicked(new Set());
	}

	const chosenPids = new Set(selected.map(({ p }) => p.pid));
	const available = players.filter(
		(p) => matchesFilters(p, filters) && !chosenPids.has(p.pid),
	);

	const add = (added: PlayerRow[]) => {
		setSelected((prev) => [...prev, ...added.map((p) => ({ p, season }))]);
		setTicked((prev) =>
			withoutPids(
				prev,
				added.map((p) => p.pid),
			),
		);
	};

	const remove = (pids: Pids) => {
		setSelected((prev) => prev.filter(({ p }) => !pids.has(p.pid)));
		setTickedChosen((prev) => withoutPids(prev, pids));
	};

	const runExport = async () => {
		setExporting(true);
		setError(undefined);
		try {
			await exportPlayers(
				new Map(selected.map(({ p, season }) => [p.pid, season])),
			);
		} catch (error_) {
			console.error(error_);
			setError(error_.message);
		}
		setExporting(false);
	};

	return {
		filters,
		setFilters,
		available,
		selected,
		ticked,
		tickedChosen,
		exporting,
		error,
		tick: (pid: number, on: boolean) =>
			setTicked((prev) =>
				on ? withPids(prev, [pid]) : withoutPids(prev, [pid]),
			),
		tickAll: (on: boolean) =>
			setTicked(on ? new Set(available.map((p) => p.pid)) : new Set()),
		tickAllChosen: (on: boolean) =>
			setTickedChosen(on ? new Set(selected.map(({ p }) => p.pid)) : new Set()),
		tickChosen: (pid: number, on: boolean) =>
			setTickedChosen((prev) =>
				on ? withPids(prev, [pid]) : withoutPids(prev, [pid]),
			),
		add,
		addTicked: () => add(players.filter((p) => ticked.has(p.pid))),
		remove,
		removeTicked: () => remove(tickedChosen),
		clear: () => {
			setSelected([]);
			setTickedChosen(new Set());
		},
		runExport,
	};
};

export type ExportPlayersState = ReturnType<typeof useExportPlayersState>;
