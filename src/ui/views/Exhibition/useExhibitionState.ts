import { useMemo, useRef, useState } from "react";
import { PHASE } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import type {
	ExhibitionGameAttributes,
	ExhibitionTeam,
} from "../../../common/exhibitionTypes.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { getGameAttributes } from "./getGameAttributes.ts";
import {
	getSimTeams,
	loadDefaultState,
	saveSettings,
} from "./savedSettings.ts";
import type {
	EngineChoice,
	ExhibitionLeagueWithSeasons,
	ExhibitionTeamAndSettings,
	GameAttributesInfo,
} from "./types.ts";
import { useLeagues } from "./useLeagues.ts";

type Teams = [
	ExhibitionTeamAndSettings | undefined,
	ExhibitionTeamAndSettings | undefined,
];

const getGameAttributesByType = (
	gameAttributesInfo: GameAttributesInfo,
	teams: Teams,
) => {
	let gameAttributes;
	if (gameAttributesInfo.type === "custom") {
		gameAttributes = gameAttributesInfo.custom;
	} else if (gameAttributesInfo.type === "t0") {
		gameAttributes = getGameAttributes(teams[0]?.gameAttributes);
	} else if (gameAttributesInfo.type === "t1") {
		gameAttributes = getGameAttributes(teams[1]?.gameAttributes);
	} else {
		gameAttributes = getGameAttributes();
	}
	return gameAttributes;
};

const useTeamSlots = () => {
	const [teams, setTeams] = useState<Teams>([undefined, undefined]);
	// Written as each side picks, so the other can avoid the same team before the page has drawn again
	const picked = useRef<Teams>([undefined, undefined]);

	const setTeam = (
		index: 0 | 1,
		league: ExhibitionLeagueWithSeasons,
		t: ExhibitionTeam | undefined,
		gameAttributes: ExhibitionGameAttributes,
	) => {
		const entry = t === undefined ? undefined : { gameAttributes, league, t };
		picked.current[index] = entry;
		setTeams((teams) => {
			let newTeams: typeof teams;
			if (index === 0) {
				newTeams = [entry, teams[1]];
			} else {
				newTeams = [teams[0], entry];
			}

			return newTeams;
		});
	};

	const takenBy = (slot: 0 | 1) => (lid: number, season: number) => {
		const other = picked.current[slot === 0 ? 1 : 0];
		return other?.league.lid === lid && other.t.season === season
			? other.t.tid
			: undefined;
	};

	return { teams, setTeam, takenBy };
};

const SAMPLED: EngineChoice = {
	kind: "sampled",
	playbooks: ["proStyle", "proStyle"],
};

// The playbooks follow their teams when home and away swap
const fieldEngine = ({ kind, playbooks }: EngineChoice, reverse: boolean) => {
	if (kind !== "field") {
		return undefined;
	}
	const [first, second] = playbooks;
	return {
		playbooks: (reverse ? [second, first] : [first, second]) as [
			typeof first,
			typeof second,
		],
	};
};

const coachedBy = ({ kind, calls }: EngineChoice, reverse: boolean) => {
	if (kind !== "field" || !calls || calls.side === "watch") {
		return undefined;
	}
	const t: 0 | 1 = reverse === (calls.team === 0) ? 1 : 0;
	return {
		t,
		offense: calls.side !== "defense",
		defense: calls.side !== "offense",
	};
};

const useGameOptions = (defaultState: ReturnType<typeof loadDefaultState>) => {
	const [neutralSite, setNeutralSite] = useState(defaultState.neutralSite);
	const [swapHomeAway, setSwapHomeAway] = useState(
		defaultState.swapHomeAway ?? false,
	);
	const [playoffIntensity] = useState(defaultState.playoffIntensity);
	const [healInjuries, setHealInjuries] = useState(
		defaultState.healInjuries ?? false,
	);

	const [engine, setEngine] = useState(defaultState.engine ?? SAMPLED);

	return {
		engine,
		setEngine,
		neutralSite,
		setNeutralSite,
		swapHomeAway,
		setSwapHomeAway,
		playoffIntensity,
		healInjuries,
		setHealInjuries,
	};
};

type SimulateArgs = {
	gameAttributesInfo: GameAttributesInfo;
	teams: Teams;
	options: ReturnType<typeof useGameOptions>;
};

const useSimulate = ({ gameAttributesInfo, teams, options }: SimulateArgs) => {
	const { busy: simmingGame, run } = useAction();
	const { neutralSite, swapHomeAway, playoffIntensity, healInjuries, engine } =
		options;

	const simulate = () =>
		run(
			async () => {
				const gameAttributes = getGameAttributesByType(
					gameAttributesInfo,
					teams,
				);

				saveSettings(
					{
						healInjuries,
						gameAttributesInfo,
						neutralSite,
						playoffIntensity,
						swapHomeAway,
						engine,
					},
					teams,
				);

				await toWorker("exhibitionGame", "simExhibitionGame", {
					neutralSite,
					healInjuries,
					gameAttributes,
					phase: playoffIntensity ? PHASE.PLAYOFFS : PHASE.REGULAR_SEASON,
					teams: getSimTeams(teams, swapHomeAway && !neutralSite),
					engine: fieldEngine(engine, swapHomeAway && !neutralSite),
					coached: coachedBy(engine, swapHomeAway && !neutralSite),
				});
			},
			{ keepProcessingOnSuccess: true },
		);

	return { simmingGame, simulate };
};

export const useExhibitionState = (
	defaultSettings: View<"exhibition">["defaultSettings"],
) => {
	// Default state comes from cache of last exhibition game, if possible
	// https://tkdodo.eu/blog/use-state-for-one-time-initializations
	const [defaultState] = useState(() => loadDefaultState(defaultSettings));

	const leagues = useLeagues();
	const { teams, setTeam, takenBy } = useTeamSlots();
	const options = useGameOptions(defaultState);
	const [gameAttributesInfo, setGameAttributesInfo] =
		useState<GameAttributesInfo>(defaultState.gameAttributesInfo);
	const [showCustomizeModal, setShowCustomizeModal] = useState(false);
	const [noUsableLeagues, setNoUsableLeagues] = useState(false);
	const leaguesDefined = useMemo(() => leagues ?? [], [leagues]);
	const simulation = useSimulate({ gameAttributesInfo, teams, options });

	return {
		defaultState,
		leagues,
		leaguesDefined,
		teams,
		setTeam,
		takenBy,
		...options,
		...simulation,
		gameAttributesInfo,
		setGameAttributesInfo,
		showCustomizeModal,
		setShowCustomizeModal,
		noUsableLeagues,
		setNoUsableLeagues,
		loadingTeams: teams[0] === undefined || teams[1] === undefined,
		currentGameAttributes: () =>
			getGameAttributesByType(gameAttributesInfo, teams),
	};
};

export type ExhibitionState = ReturnType<typeof useExhibitionState>;
