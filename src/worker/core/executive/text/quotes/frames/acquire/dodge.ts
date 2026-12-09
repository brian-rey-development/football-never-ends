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
			"I'm not discussing the financial side. We've added {playerName}, and [we're pleased about that|we're ready to get to work].",
			blunt(),
		],
		[
			"acquire.dodge.candid.close.01",
			F,
			CLOSE,
			"Ask me about that once {he}'s [played a game|been through a few practices] with us.",
			diplo(),
		],
		[
			"acquire.dodge.candid.close.02",
			F,
			CLOSE,
			"We're talking about {playerLastName}, [not the rest of our offseason|not every other option we had].",
			diplo(),
		],
	]),
	...group(ACQUIRE, "dodge", false, [
		[
			"acquire.dodge.guarded.lead.01",
			F,
			LEAD,
			"{playerName} makes our {positionRoom} better. [That's why we made the move|It's really that simple].",
			blunt(),
		],
		[
			"acquire.dodge.guarded.body.01",
			F,
			BODY,
			"A lot of what's being reported about our plans is [speculation|news to me].",
			diplo(),
		],
		[
			"acquire.dodge.guarded.close.01",
			P,
			CLOSE,
			"[It's one transaction|We've made one move]. [I wouldn't read any more into it|Let's leave it at that].",
			blunt(),
		],
		[
			"acquire.dodge.guarded.close.02",
			P,
			CLOSE,
			"[That's all I'll say|I'm going to leave it there] on {playerLastName}.",
			blunt(),
		],
		[
			"acquire.dodge.guarded.close.03",
			F,
			CLOSE,
			"[We'll announce any other moves when they're done|If there's another move, we'll let you know].",
			diplo(),
		],
	]),
];
