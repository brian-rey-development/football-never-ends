import type { QuoteFrame } from "../schema.ts";
import {
	ACQUIRE,
	blunt,
	BODY,
	CLOSE,
	diplo,
	F,
	group,
	LEAD,
	P,
} from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(ACQUIRE, "dodge", true, [
		[
			"acquire.dodge.candid.lead.01",
			P,
			LEAD,
			"Not getting into the money. {playerName} is here, and [that's the story|that's your headline].",
			blunt(),
		],
		[
			"acquire.dodge.candid.close.01",
			F,
			CLOSE,
			"Ask me again once {he}'s [taken a snap|had a practice] for us.",
			diplo(),
		],
		[
			"acquire.dodge.candid.close.02",
			F,
			CLOSE,
			"{playerLastName} is the [part that matters|part worth writing about].",
			diplo(),
		],
	]),
	...group(ACQUIRE, "dodge", false, [
		[
			"acquire.dodge.guarded.lead.01",
			F,
			LEAD,
			"{playerName} helps our {positionRoom}. [That's the whole story|There's not much more to it].",
			blunt(),
		],
		[
			"acquire.dodge.guarded.body.01",
			F,
			BODY,
			"You guys know more about our roster plans than I do, [apparently|it sounds like].",
			diplo(),
		],
		[
			"acquire.dodge.guarded.close.01",
			P,
			CLOSE,
			"[One move|It's one move]. [Don't make it bigger than it is|Let's not write a book about it].",
			blunt(),
		],
		[
			"acquire.dodge.guarded.close.02",
			P,
			CLOSE,
			"[That's it from me|That's all from me] on {playerLastName}.",
			blunt(),
		],
		[
			"acquire.dodge.guarded.close.03",
			F,
			CLOSE,
			"[You'll see the rest on the transaction wire|The rest is on the transaction wire].",
			diplo(),
		],
	]),
];
