import type { RealPlayerPhotos } from "../../../common/schemas.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type {
	NewLeaguePlayer,
	PlayerFileRow,
	PreProcessParams,
	RealPhotoPlayer,
} from "./createStream/types.ts";
import getRookieContractLength from "../draft/getRookieContractLength.ts";
import addToFreeAgents from "../player/addToFreeAgents.ts";
import augmentPartialPlayer from "../player/augmentPartialPlayer.ts";

const findRealPlayerPhoto = (
	realPlayerPhotos: RealPlayerPhotos,
	srID: string,
	p: RealPhotoPlayer,
) => {
	const photo = realPlayerPhotos[srID];
	if (photo !== undefined) {
		return photo;
	}

	const name = (p.name ?? `${p.firstName} ${p.lastName}`)
		.replaceAll(" ", "_")
		.toLowerCase();

	// Keep in sync with bbgm-rosters
	return (
		realPlayerPhotos[`dp_${p.draft.year}_${name}`] ??
		realPlayerPhotos[`dp_${name}`]
	);
};

// Do this before augment so it doesn't need to create a face
// p.imgURL check means creating a league with specified images does not get overwritten
const applyRealPlayerPhotos = (
	realPlayerPhotos: RealPlayerPhotos | undefined,
	p: RealPhotoPlayer,
) => {
	const hasPhoto = p.imgURL && p.imgURL !== "/img/blank-face.png";
	if (!realPlayerPhotos || !p.srID || hasPhoto) {
		return;
	}

	const photo = findRealPlayerPhoto(realPlayerPhotos, p.srID, p);
	if (typeof photo === "string") {
		p.imgURL = photo;
	} else if (photo !== undefined) {
		// Empty imgURL so the face is displayed rather than the blank face image
		p.imgURL = "";
		p.face = helpers.deepCopy(photo);
	}
};

// Impute rookie contract status if there is no contract for this player, or if the entire league file has no rookie contracts. Don't check draftPickAutoContract here because we want all rookie contracts to be labeled as such, not just rookie scale contracts.
const imputeRookieContract = (
	p2: NewLeaguePlayer,
	noContractInfo: boolean,
	hasRookieContracts: boolean | undefined,
) => {
	if (p2.tid < 0 || !(noContractInfo || !hasRookieContracts)) {
		return;
	}

	const rookieContractLength = getRookieContractLength(p2.draft.round);
	const rookieContractExp = p2.draft.year + rookieContractLength;

	if (rookieContractExp >= g.get("season")) {
		p2.rookieContract = true;
	}
};

type NewLeaguePlayerInputs = {
	p: PlayerFileRow;
} & Pick<
	PreProcessParams,
	| "activeTids"
	| "hasRookieContracts"
	| "noStartingInjuries"
	| "realPlayerPhotos"
>;

// No current contract or contract demand in the file, so augmentPartialPlayer gave him a placeholder contract demand (see repairContracts), which needs to be normalized. Then for players on a team, that will become their contract. Past contracts don't matter, like for a real player with no contract data for this season.
const markPlaceholderContract = (p: PlayerFileRow, p2: NewLeaguePlayer) => {
	const noContractInfo = !p.contractDemand && p2.contractDemand !== undefined;
	if (noContractInfo && p2.contractDemand) {
		p2.contractDemand.temp = true;
	}
	return noContractInfo;
};

const processPlayerNewLeague = async (inputs: NewLeaguePlayerInputs) => {
	const { p, activeTids } = inputs;
	applyRealPlayerPhotos(inputs.realPlayerPhotos, p);

	const p2: NewLeaguePlayer = await augmentPartialPlayer({ ...p });

	const noContractInfo = markPlaceholderContract(p, p2);
	imputeRookieContract(p2, noContractInfo, inputs.hasRookieContracts);

	if (p2.tid >= 0 && !activeTids.includes(p2.tid)) {
		// His team was removed from the league
		addToFreeAgents(p2, {}, undefined);
	}

	if (inputs.noStartingInjuries && p.injury) {
		p2.injury = { type: "Healthy", gamesRemaining: 0 };
	}

	return p2;
};

export default processPlayerNewLeague;
