import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import { PHASE } from "../../../common/constants.ts";

type ExistingPick = DraftPick & {
	keep?: boolean;
};

type SeasonPickContext = {
	season: number;
	existingPicks: ExistingPick[];
	ongoingDraft: boolean;
	skipRepeatSeason: boolean;
	userTids: number[];
	challengeNoDraftPicks: boolean;
};

const reconcileExistingPick = (
	ctx: SeasonPickContext,
	existingPick: ExistingPick,
	skipChallengeMode: boolean,
) => {
	const deletePick =
		(skipChallengeMode && ctx.userTids.includes(existingPick.tid)) ||
		ctx.skipRepeatSeason;
	if (!deletePick) {
		existingPick.keep = true;
	}
};

const planTeamPick = (
	ctx: SeasonPickContext,
	t: { tid: number },
	round: number,
) => {
	// If a pick already exists in the database, no need to create it
	const existingPick = ctx.existingPicks.find((dp) => {
		return t.tid === dp.originalTid && round === dp.round;
	});

	const skipChallengeMode =
		ctx.challengeNoDraftPicks && ctx.userTids.includes(t.tid);

	if (existingPick) {
		reconcileExistingPick(ctx, existingPick, skipChallengeMode);
		return undefined;
	}

	if (!ctx.ongoingDraft && !skipChallengeMode && !ctx.skipRepeatSeason) {
		const { tid } = t;
		return { tid, originalTid: tid, round, pick: 0, season: ctx.season };
	}
	return undefined;
};

const buildSeasonPickContext = (
	season: number,
	existingPicks: ExistingPick[],
): SeasonPickContext => ({
	season,
	existingPicks,
	// If draft is ongoing, don't create picks because some may have already been used. And in the case that all have been used, there's no way to know for sure, so this is the best we can do.
	ongoingDraft: g.get("season") === season && g.get("phase") === PHASE.DRAFT,
	skipRepeatSeason: !!g.get("repeatSeason"),
	userTids: g.get("userTids"),
	challengeNoDraftPicks: g.get("challengeNoDraftPicks"),
});

// Add a new set of draft picks, or confirm that the existing picks are correct (because this is idempotent!)
const doSeason = async (season: number, existingPicks: ExistingPick[]) => {
	const teams = await idb.cache.teams.getAll();
	const ctx = buildSeasonPickContext(season, existingPicks);

	const draftPicksToSave = [];
	for (let round = 1; round <= g.get("numDraftRounds"); round++) {
		for (const t of teams) {
			const newPick = t.disabled ? undefined : planTeamPick(ctx, t, round);
			if (newPick) {
				draftPicksToSave.push(newPick);
			}
		}
	}

	await idb.cache.draftPicks.addAll(draftPicksToSave);
};

const getNumSeasons = (afterDraft: boolean | undefined) => {
	if (g.get("draftType") === "freeAgents") {
		return 0;
	}

	const numSeasons = g.get("numSeasonsFutureDraftPicks");
	if (
		numSeasons <= 0 &&
		g.get("phase") >= PHASE.DRAFT_LOTTERY &&
		g.get("phase") <= PHASE.DRAFT &&
		!afterDraft
	) {
		// We kind of need one season at least, for the actual draft
		return 1;
	}
	return numSeasons;
};

const keepSpecialDraftPicks = (existingPicks: ExistingPick[]) => {
	if (g.get("phase") === PHASE.FANTASY_DRAFT) {
		for (const existingPick of existingPicks) {
			if (existingPick.season === "fantasy") {
				existingPick.keep = true;
			}
		}
	} else if (g.get("phase") === PHASE.EXPANSION_DRAFT) {
		for (const existingPick of existingPicks) {
			if (existingPick.season === "expansion") {
				existingPick.keep = true;
			}
		}
	}
};

const deleteObsoletePicks = async (existingPicks: ExistingPick[]) => {
	for (const existingPick of existingPicks) {
		if (!existingPick.keep) {
			await idb.cache.draftPicks.delete(existingPick.dpid);
		}
	}
};

const genPicks = async ({
	afterDraft,
}: {
	afterDraft?: boolean;
} = {}) => {
	// If a pick already exists, do nothing. Unless it needs to be deleted because of challenge mode or some other reason.
	const existingPicks: ExistingPick[] = helpers.deepCopy(
		await idb.cache.draftPicks.getAll(),
	);

	const numSeasons = getNumSeasons(afterDraft);

	const dpOffset = g.get("phase") > PHASE.DRAFT || afterDraft ? 1 : 0;
	const existingPicksBySeason = Map.groupBy(existingPicks, (dp) => dp.season);
	for (let i = 0; i < numSeasons; i++) {
		const draftYear = g.get("season") + dpOffset + i;
		await doSeason(draftYear, existingPicksBySeason.get(draftYear) ?? []);
	}

	keepSpecialDraftPicks(existingPicks);

	// Delete any obsolete picks
	await deleteObsoletePicks(existingPicks);
};

export default genPicks;
