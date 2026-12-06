import { clamp } from "@fne/kernel";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import type { View } from "@fne/contract";
import { posRatings } from "../../../common/posRatings.ts";
import { getField } from "../../../common/utils.ts";
import { helpers } from "../../util/helpers.ts";
import type { FormPlayer } from "./types.ts";

const MAX_RATING = 100;
const EXTRA_RATING_KEYS = ["stre", "spd", "endu"];

export type FormState = {
	appearanceOption: string;
	saving: boolean;
	p: FormPlayer;
	contractVariable: boolean;
	contractAmounts: string[];
};

export type SetFormState = Dispatch<SetStateAction<FormState>>;

export type ChangeLike =
	| ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
	| {
			target: {
				value: unknown;
				checked?: boolean;
			};
	  };

export type HandleChange = (
	type: string,
	field: string,
	event: ChangeLike,
) => void;

export const initialFormState = (
	props: View<"customizePlayer">,
	season: number,
): FormState => {
	const p: FormPlayer = {
		...helpers.deepCopy(props.p),
		contract: {
			...props.contract,
			amount: props.contract.amount / 1000,
		},
		age: season - props.p.born.year,
		face: JSON.stringify(props.p.face, null, 2),
	};

	return {
		appearanceOption: props.appearanceOption,
		saving: false,
		p,

		// Different amounts in different seasons, in millions of dollars, starting at props.contractSeasons.start
		contractVariable: props.contractVariable,
		contractAmounts: props.contractSeasons.amounts.map((amount) =>
			String(amount / 1000),
		),
	};
};

// Contract demands always have the same amount every season, so different amounts are only possible for a player who will have a signed contract. This matches applyCustomizedContract in the worker.
export const getCanBeVariable = (
	props: View<"customizePlayer">,
	tid: number,
) => {
	if (props.hasCurrentContract) {
		// He keeps his contract, unless he's moved off his team
		return tid >= 0 || tid === props.originalTid;
	}
	// He signs a contract if he's moved onto a team. A player who was already on a team without a contract is an unsigned draft pick.
	const fromTeam = props.originalTid !== undefined && props.originalTid >= 0;
	return tid >= 0 && !fromTeam;
};

// Switching modes keeps the same contract, as close as possible
export const toggleContractVariable = (
	prevState: FormState,
	start: number,
): FormState => {
	if (prevState.contractVariable) {
		const amount = helpers.localeParseFloat(prevState.contractAmounts[0]!);
		return {
			...prevState,
			contractVariable: false,
			p: {
				...prevState.p,
				contract: {
					...prevState.p.contract,
					amount: Number.isNaN(amount) ? prevState.p.contract.amount : amount,
					exp: start + prevState.contractAmounts.length - 1,
				},
			},
		};
	}

	const exp = Number.parseInt(String(prevState.p.contract.exp));
	const numSeasons = Number.isNaN(exp) ? 1 : Math.max(exp - start + 1, 1);
	return {
		...prevState,
		contractVariable: true,
		contractAmounts: Array(numSeasons).fill(
			String(prevState.p.contract.amount),
		),
	};
};

export const adjustRatingsState = (
	prevState: FormState,
	amount: number,
	autoPos: string,
): FormState => {
	const p = prevState.p;
	const r = p.ratings.length - 1;
	const oldRatings = p.ratings[r]!;
	const pos = p.pos ?? autoPos;
	const keys = [...posRatings(pos), ...EXTRA_RATING_KEYS];

	const newRatings: Record<string, number> = {};
	for (const key of keys) {
		if (key === "hgt") {
			continue;
		}
		newRatings[key] = clamp(
			Number.parseInt(String(getField(oldRatings, key))) + amount,
			0,
			MAX_RATING,
		);
	}

	const ratings = [...p.ratings];
	ratings[r] = {
		...oldRatings,
		...newRatings,
	};

	return {
		...prevState,
		p: { ...p, ratings },
	};
};

export type UpdatePlayer = (update: (p: FormPlayer) => FormPlayer) => void;

export type SectionProps = {
	p: FormPlayer;
	godMode: boolean;
	handleChange: HandleChange;
	updateP: UpdatePlayer;
};
