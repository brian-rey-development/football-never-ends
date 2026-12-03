import type { View } from "@fne/contract";
import type { Phase } from "../../../common/types/phase.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import { copyValidValues, parseContractAmount } from "./copyValidValues.ts";
import type { FormState } from "./formState.ts";
import type { PlayerWithContract } from "./types.ts";

type SaveInput = {
	props: View<"customizePlayer">;
	state: FormState;
	contractVariable: boolean;
	minContract: number;
	phase: Phase;
	season: number;
};

const buildPlayer = ({
	props,
	state,
	minContract,
	phase,
	season,
}: SaveInput) => {
	const p: PlayerWithContract = {
		...helpers.deepCopy(props.p),
		contract: helpers.deepCopy(props.contract),
	};

	// Copy over values from state, if they're valid
	const recomputePosOvrPot = copyValidValues(
		state.p,
		p,
		minContract,
		phase,
		season,
	);

	// Only save image URL if it's selected
	if (state.appearanceOption !== "Image URL") {
		p.imgURL = "";
	}

	return { p, recomputePosOvrPot };
};

const buildContractSeasons = ({
	props,
	state,
	contractVariable,
	minContract,
}: SaveInput) => {
	if (!contractVariable) {
		return undefined;
	}
	return {
		start: props.contractSeasons.start,
		amounts: state.contractAmounts.map((amount) =>
			parseContractAmount(amount, minContract),
		),
	};
};

export const savePlayer = async (input: SaveInput) => {
	const { p, recomputePosOvrPot } = buildPlayer(input);

	const pid = await toWorker("main", "upsertCustomizedPlayer", {
		p,
		contractSeasons: buildContractSeasons(input),
		originalTid: input.props.originalTid,
		season: input.season,
		recomputePosOvrPot,
	});

	realtimeUpdate([], helpers.leagueUrl(["player", pid]));
};
