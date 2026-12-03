import { MOOD_TRAITS } from "../../../common/constants.ts";
import { helpers } from "../../util/helpers.ts";
import type { FormState } from "./formState.ts";
import type { FormPlayer } from "./types.ts";

const NESTED_TYPES = ["born", "contract", "draft", "injury"] as const;

const changeRoot = (p: FormPlayer, field: string, val: unknown) => {
	if (field === "hof") {
		if (val === "yes") {
			p.hof = 1;
		} else {
			delete p.hof;
		}
	} else if (field === "pos" && val === "auto") {
		delete p.pos;
	} else {
		Object.assign(p, { [field]: val });
	}
};

const toggleMoodTrait = (p: FormPlayer, field: string) => {
	const moodTrait = helpers.keys(MOOD_TRAITS).find((trait) => trait === field);
	if (!moodTrait) {
		return false;
	}
	if (p.moodTraits.includes(moodTrait)) {
		p.moodTraits = p.moodTraits.filter((trait) => trait !== moodTrait);
	} else {
		p.moodTraits.push(moodTrait);
		p.moodTraits.sort();
	}
	return true;
};

const changeRating = (p: FormPlayer, field: string, value: unknown) => {
	const index = p.ratings.length - 1;
	p.ratings[index] = Object.assign({}, p.ratings[index], {
		[field]: value,
	});
};

export const applyChange = (
	prevState: FormState,
	type: string,
	field: string,
	val: unknown,
	checked: boolean | undefined,
): FormState => {
	const p = prevState.p;

	if (type === "root") {
		changeRoot(p, field, val);
	} else if (type === "moodTraits") {
		if (!toggleMoodTrait(p, field)) {
			return prevState;
		}
	} else if (type === "rating") {
		changeRating(p, field, field === "locked" ? checked : val);
	} else {
		const nestedType = NESTED_TYPES.find((nested) => nested === type);
		if (nestedType) {
			Object.assign(p[nestedType], { [field]: val });
		}
	}

	return {
		...prevState,
		p,
	};
};
