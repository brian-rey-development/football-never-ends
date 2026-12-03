import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { RealTeamInfo } from "../../../common/schemas.ts";
import type {
	ExhibitionTeam,
	ExhibitionGameAttributes,
} from "../../../common/exhibitionTypes.ts";
import { orderBy } from "../../../common/utils.ts";
import { choice, randInt } from "../../../common/random.ts";
import { toWorker } from "../../util/toWorker.ts";
import { applyRealTeamInfos } from "../NewLeague/applyRealTeamInfos.ts";
import { getGameAttributes } from "./getGameAttributes.ts";
import type {
	CachedTeam,
	ExhibitionLeague,
	ExhibitionLeagueWithSeasons,
	OnTeamChange,
} from "./types.ts";

const PID_OFFSET_PER_SLOT = 1e6;

type TidInput = number | "random" | undefined;

const pickTeam = (
	newTeams: ExhibitionTeam[],
	tidInput: TidInput,
	prevTeam: ExhibitionTeam | undefined,
) => {
	if (tidInput === "random") {
		return choice(newTeams);
	}

	let newTeam;
	if (typeof tidInput === "number") {
		newTeam = newTeams.find((t) => t.tid === tidInput);
	}
	if (!newTeam) {
		newTeam =
			newTeams.find((t) => t.abbrev === prevTeam?.abbrev) ??
			newTeams.find((t) => t.region === prevTeam?.region) ??
			newTeams[0]!;
	}
	return newTeam;
};

export type SelectTeamArgs = {
	index: number;
	initialTeam?: CachedTeam;
	leagues: ExhibitionLeague[];
	onChange: OnTeamChange;
	onNoUsableLeagues: () => void;
	realTeamInfo: RealTeamInfo | undefined;
};

const useSelectTeamStore = () => {
	const [league, setLeague] = useState<
		ExhibitionLeagueWithSeasons | undefined
	>();
	const [season, setSeason] = useState(0);
	const [loadingTeams, setLoadingTeams] = useState(true);
	const [tid, setTid] = useState(0);
	const [teams, setTeams] = useState<ExhibitionTeam[]>([]);
	const [gameAttributes, setGameAttributes] =
		useState<ExhibitionGameAttributes>(getGameAttributes);

	return {
		league,
		setLeague,
		season,
		setSeason,
		loadingTeams,
		setLoadingTeams,
		tid,
		setTid,
		teams,
		setTeams,
		gameAttributes,
		setGameAttributes,
	};
};

type Store = ReturnType<typeof useSelectTeamStore>;

const makeLoadLeague = (store: Store) => async (lid: number) => {
	const seasons = await toWorker("exhibitionGame", "getSeasons", lid);
	if (!seasons) {
		return;
	}
	const newLeague: ExhibitionLeagueWithSeasons = {
		type: "league",
		lid,
		...seasons,
	};

	store.setLeague(newLeague);

	return newLeague;
};

const makeLoadTeams =
	(store: Store, { index, onChange, realTeamInfo }: SelectTeamArgs) =>
	async (
		league: ExhibitionLeagueWithSeasons,
		season: number,
		tidInput?: TidInput,
	) => {
		store.setLoadingTeams(true);
		onChange(league, undefined, getGameAttributes());

		const newInfo = await toWorker("exhibitionGame", "getSeasonInfo", {
			type: "league",
			lid: league.lid,
			season,
			pidOffset: index * PID_OFFSET_PER_SLOT,
		});
		const newTeams = orderBy(
			applyRealTeamInfos(newInfo.teams, realTeamInfo, season),
			["region", "name", "tid"],
		);

		const newTeam = pickTeam(
			newTeams,
			tidInput,
			store.teams.find((t) => t.tid === store.tid),
		);
		const newGameAttributes = getGameAttributes(newInfo.gameAttributes);

		store.setTeams(newTeams);
		store.setTid(newTeam.tid);
		store.setGameAttributes(newGameAttributes);
		store.setLoadingTeams(false);

		onChange(league, newTeam, newGameAttributes);
	};

const makeLoaders = (store: Store, args: SelectTeamArgs) => {
	const loadLeague = makeLoadLeague(store);
	const loadTeams = makeLoadTeams(store, args);

	const loadRandomSeason = async (league: ExhibitionLeagueWithSeasons) => {
		const randomSeason = randInt(league.seasonStart, league.seasonEnd);
		store.setSeason(randomSeason);
		await loadTeams(league, randomSeason, "random");
	};

	const loadCachedTeam = async (cached: CachedTeam) => {
		const league = await loadLeague(cached.lid);
		if (!league) {
			return false;
		}
		store.setSeason(cached.season);
		await loadTeams(league, cached.season, cached.tid);
		return true;
	};

	return { loadLeague, loadTeams, loadRandomSeason, loadCachedTeam };
};

type Loaders = ReturnType<typeof makeLoaders>;

const useInitialLoad = (
	{ initialTeam, leagues, onNoUsableLeagues }: SelectTeamArgs,
	{ loadLeague, loadRandomSeason, loadCachedTeam }: Loaders,
) => {
	const awaitingInitialLoad = useRef(true);
	const loadInitialTeam = useEffectEvent(
		async (leagues: ExhibitionLeague[]) => {
			// We only want to do this once, on initial load ideally, but we may have to wait for leagues to be provided
			if (!awaitingInitialLoad.current || leagues.length === 0) {
				return;
			}
			awaitingInitialLoad.current = false;

			try {
				if (
					initialTeam?.type === "league" &&
					(await loadCachedTeam(initialTeam))
				) {
					return;
				}
			} catch (error) {
				console.error(error);
			}

			// Use the first league that loads, skipping any with missing/corrupted data
			const lids = leagues.map((league) => league.lid);
			for (const lid of lids) {
				const league = await loadLeague(lid);
				if (league) {
					await loadRandomSeason(league);
					return;
				}
			}

			onNoUsableLeagues();
		},
	);

	useLayoutEffect(() => {
		loadInitialTeam(leagues);
	}, [leagues]);
};

export const useSelectTeamState = (args: SelectTeamArgs) => {
	const store = useSelectTeamStore();
	const loaders = makeLoaders(store, args);
	useInitialLoad(args, loaders);

	const { league, season, tid, teams, loadingTeams, gameAttributes } = store;

	const changeLeague = async (lid: number) => {
		const loaded = await loaders.loadLeague(lid);
		if (!loaded) {
			return false;
		}
		store.setSeason(loaded.seasonEnd);
		await loaders.loadTeams(loaded, loaded.seasonEnd);
		return true;
	};

	const changeSeason = async (value: number) => {
		store.setSeason(value);
		await loaders.loadTeams(league!, value);
	};

	const changeTeam = (newTid: number) => {
		store.setTid(newTid);
		const newTeam = teams.find((t) => t.tid === newTid);
		args.onChange(league!, newTeam, gameAttributes);
	};

	return {
		league,
		season,
		tid,
		teams,
		loadingTeams,
		selected: teams.find((t) => t.tid === tid),
		changeLeague,
		changeSeason,
		changeTeam,
		randomize: () => loaders.loadRandomSeason(league!),
	};
};
