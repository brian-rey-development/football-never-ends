import type { SdContext } from "./types.ts";

// How each field of SdContext reaches a cache key. The key holds KEY_FIELDS, in this order. GENERATION_FIELDS are the same for every entry of a generation, which the cache starts afresh when they change. DERIVED_FIELDS are made from fields in the key (or from the row, which the cache compares by value), so they add nothing to it. The check below fails to compile when a field is added to SdContext and listed in none of them, so a new input can't be left out of the key.
const KEY_FIELDS = [
	"scoutingLevel",
	"playerKey",
	"errorTid",
	"biasTid",
	"aiPotential",
	"ownSeasons",
	"reportHistory",
	"injuryHistory",
	"playShares",
	"bornYear",
	"draftYear",
] as const satisfies readonly (keyof SdContext)[];
// What a player's reports say about how well they agree is drawn for the player, so only a player with reports has his own knowledge. Everything else about him is shared with others who are known alike, and so are their estimates' sds.
export const getKnowledgeKey = (context: SdContext) => {
	const shared = context.reportHistory === "";
	let key = "";
	for (const field of KEY_FIELDS) {
		key += `${field === "playerKey" && shared ? "" : context[field]}:`;
	}
	return key;
};

// What makes cached estimates unusable all at once: another league, season or scouting seed. The phase is not one, because what a phase changes in an estimate (the seasons that count as played, and the scouting level the team has) is in the key, so an estimate made in one phase is still the estimate in the next while the team knows what it knew. The text is rebuilt only when one of them changes.
export const createGenerationLabel = () => {
	let last = { lid: -1, season: -1, seed: -1, text: "" };
	return (context: SdContext) => {
		const { lid, season, seed } = context;
		if (last.lid !== lid || last.season !== season || last.seed !== seed) {
			last = { lid, season, seed, text: `${lid}:${season}:${seed}` };
		}
		return last.text;
	};
};
