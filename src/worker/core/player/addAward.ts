import type { PlayerAward } from "../../../common/types/awards.ts";

type AwardGroup =
	| { type: "conf"; cid: number }
	| { type: "div"; did: number }
	| undefined;

const getGroupPart = (group: AwardGroup) => {
	if (group?.type === "conf") {
		return [group.type, group.cid];
	}
	return group?.type === "div" ? [group.type, group.did] : [];
};

const hashAward = (award: PlayerAward) => {
	if (award.type !== undefined) {
		return JSON.stringify([award.season, award.type]);
	}

	const base = [
		award.season,
		award.name,
		award.shortName,
		award.index,
		award.rank,
	];
	const groupPart = getGroupPart(award.group);
	return JSON.stringify(
		award.numTeams === undefined
			? [...base, groupPart, award.actAs]
			: [...base, award.numTeams, groupPart],
	);
};

const addAward = (
	p: {
		awards: PlayerAward[];
	},
	award: PlayerAward,
) => {
	const hash = hashAward(award);

	for (const award of p.awards) {
		if (hashAward(award) === hash) {
			// Don't add the same award twice, in case some weird situation leads to that happening
			return;
		}
	}

	p.awards.push(award);
};

export default addAward;
