import { MOOD_TRAITS } from "../../../common/constants.ts";
import { choiceWith, type Rng } from "@fne/kernel";
import type { MoodTrait } from "../../../common/types/player.ts";
import helpers from "../../util/helpers.ts";

const MOOD_TRAIT_KEYS = helpers.keys(MOOD_TRAITS);

const genMoodTraits = (rng: Rng = Math.random) => {
	const moodTraits: MoodTrait[] = [choiceWith(rng, MOOD_TRAIT_KEYS)];
	if (rng() < 0.5) {
		moodTraits.push(
			choiceWith(
				rng,
				MOOD_TRAIT_KEYS.filter((trait) => trait !== moodTraits[0]),
			),
		);
	}
	moodTraits.sort();

	return moodTraits;
};

export default genMoodTraits;
