import { PHASE, PLAYER } from "../../../../common/constants.ts";
import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import college from "../../college/index.ts";
import genPlayersWithoutSaving from "../../draft/genPlayersWithoutSaving.ts";

const REQUIRED_DRAFT_YEARS = 3;

const shouldGenerateForUpcomingDraft = () =>
	// If the draft has already happened this season but next year's class hasn't been bumped up, don't create any PLAYER.UNDRAFTED
	g.get("phase") <= PHASE.DRAFT_LOTTERY ||
	g.get("phase") >= PHASE.RESIGN_PLAYERS;

const shouldFillDraftClass = (season: number, upcomingDraftYear: number) => {
	if (college.draft.classComesFromCollege(season)) {
		return false;
	}

	// Should never happen, but maybe in custom file or God Mode
	if (season < upcomingDraftYear) {
		return false;
	}

	return season > upcomingDraftYear || shouldGenerateForUpcomingDraft();
};

const fillDraftClasses = async (
	players: PlayerWithoutKey[],
	draftProspectsByDraftYear: Map<number, PlayerWithoutKey[]>,
	upcomingDraftYear: number,
) => {
	for (const [season, draftClass] of draftProspectsByDraftYear) {
		if (shouldFillDraftClass(season, upcomingDraftYear)) {
			const extraPlayers = await genPlayersWithoutSaving(season, draftClass);
			players.push(...extraPlayers);
		}
	}
};

const groupProspectsByDraftYear = (
	players: PlayerWithoutKey[],
	seasonOffset: number,
) => {
	const draftProspectsByDraftYear = Map.groupBy(
		players.filter((p) => p.tid === PLAYER.UNDRAFTED),
		(p) => p.draft.year,
	);

	for (let i = 0; i < REQUIRED_DRAFT_YEARS; i++) {
		const year = g.get("season") + seasonOffset + i;
		if (!draftProspectsByDraftYear.has(year)) {
			draftProspectsByDraftYear.set(year, []);
		}
	}
	return draftProspectsByDraftYear;
};

const addDraftProspects = async ({
	players,
}: {
	players: PlayerWithoutKey[];
}) => {
	const seasonOffset = g.get("phase") >= PHASE.RESIGN_PLAYERS ? 1 : 0;
	const byDraftYear = groupProspectsByDraftYear(players, seasonOffset);

	if (g.get("phase") >= 0) {
		const upcomingDraftYear = g.get("season") + seasonOffset;
		await fillDraftClasses(players, byDraftYear, upcomingDraftYear);
	}
};

export default addDraftProspects;
