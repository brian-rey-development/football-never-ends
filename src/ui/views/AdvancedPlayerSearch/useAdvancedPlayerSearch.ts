import { useEffectEvent, useLayoutEffect, useState } from "react";
import type { View, WorkerApi } from "@fne/contract";
import { toWorker } from "../../util/toWorker.ts";
import { filtersFromEditable, filtersToEditable } from "./filterEditing.ts";

type Props = View<"advancedPlayerSearch">;
type Players = Awaited<ReturnType<WorkerApi["main"]["advancedPlayerSearch"]>>;

export const useSearchInputs = (props: Props) => {
	const [[seasonStart, seasonEnd], setSeasonRange] = useState<[number, number]>(
		[props.seasonStart, props.seasonEnd],
	);
	const [singleSeason, setSingleSeason] = useState(props.singleSeason);
	const [playoffs, setPlayoffs] = useState(props.playoffs);
	const [statType] = useState(props.statType);
	const [filters, setFilters] = useState(() => {
		return filtersToEditable(props.filters);
	});
	const [showStatTypes, setShowStatTypes] = useState(props.showStatTypes);

	return {
		seasonStart,
		seasonEnd,
		setSeasonRange,
		singleSeason,
		setSingleSeason,
		playoffs,
		setPlayoffs,
		statType,
		filters,
		setFilters,
		showStatTypes,
		setShowStatTypes,
	};
};

export type SearchInputs = ReturnType<typeof useSearchInputs>;

const searchPlayers = async (inputs: SearchInputs) => {
	const { seasonStart, seasonEnd, singleSeason, playoffs, statType } = inputs;
	const { showStatTypes } = inputs;
	const filters = filtersFromEditable(inputs.filters);

	const players = await toWorker("main", "advancedPlayerSearch", {
		seasonStart,
		seasonEnd,
		singleSeason,
		playoffs,
		statType,
		filters,
		showStatTypes,
	});

	return {
		players,
		seasonStart,
		seasonEnd,
		singleSeason,
		playoffs,
		statType,
		filters,
		showStatTypes,
	};
};

export type SearchRun = ReturnType<typeof usePlayerFetch>["rendered"];

export const usePlayerFetch = (inputs: SearchInputs, props: Props) => {
	const [fetchingPlayers, setFetchingPlayers] = useState(false);

	const [rendered, setRendered] = useState({
		run: 0,
		players: undefined as Players | undefined,
		seasonStart: inputs.seasonStart,
		seasonEnd: inputs.seasonEnd,
		singleSeason: inputs.singleSeason,
		playoffs: inputs.playoffs,
		statType: inputs.statType,
		filters: props.filters,
		showStatTypes: inputs.showStatTypes,
	});

	const updatePlayers = async () => {
		setFetchingPlayers(true);
		const next = await searchPlayers(inputs);
		setRendered((prev) => ({ ...next, run: prev.run + 1 }));
		setFetchingPlayers(false);
	};

	const loadInitialPlayers = useEffectEvent(() => {
		// If URL has some parameters in it, load initial players
		if (!location.pathname.endsWith("/advanced_player_search")) {
			updatePlayers();
		}
	});

	useLayoutEffect(() => {
		loadInitialPlayers();
	}, []);

	return { fetchingPlayers, rendered, updatePlayers };
};
