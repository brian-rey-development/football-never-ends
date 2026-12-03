import type { QuoteFrame } from "../schema.ts";
import { ACQUIRE, blunt, BODY, CLOSE, diplo, F, group, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(ACQUIRE, "talkPlan", true, [
		[
			"acquire.plan.candid.body.01",
			P,
			BODY,
			"We're not done. [I've got another call to make tonight|There's another call I'm making tonight].",
			blunt("opportunist"),
		],
		[
			"acquire.plan.candid.body.02",
			P,
			BODY,
			"This is for the group we have [right now|this year], and you only get so many years where a roster lines up like this one, a handful in a whole career if you're lucky.",
			blunt("gambler"),
		],
		[
			"acquire.plan.candid.close.01",
			P,
			CLOSE,
			"Plan hasn't changed since [January|the combine].",
			blunt(),
		],
		[
			"acquire.plan.candid.close.02",
			F,
			CLOSE,
			"If the price is right on another one, [we'll do it again|we'll be back on the phone].",
			diplo("opportunist"),
		],
		[
			"acquire.plan.candid.close.03",
			P,
			CLOSE,
			"[My phone's on|Phones are on]. It's always on.",
			blunt("opportunist"),
		],
	]),
	...group(ACQUIRE, "talkPlan", false, [
		[
			"acquire.plan.guarded.body.01",
			P,
			BODY,
			"Next year is next year. [We'll worry about it then|I'll worry about it when it gets here].",
			diplo(),
		],
		[
			"acquire.plan.guarded.body.02",
			F,
			BODY,
			"Every team has a list. Ours stays in [my desk|a drawer].",
			blunt(),
		],
		[
			"acquire.plan.guarded.body.03",
			P,
			BODY,
			"[I don't do five-year plans|Five-year plans are for consultants]. The next game is the plan.",
			blunt(),
		],
		[
			"acquire.plan.guarded.body.04",
			F,
			BODY,
			"If I had the whole plan written down, I wouldn't [read it to you guys|bring it in here].",
			diplo(),
		],
		[
			"acquire.plan.guarded.close.01",
			P,
			CLOSE,
			"[More on that in the spring|More on that later], [maybe|probably].",
			diplo(),
		],
		[
			"acquire.plan.guarded.close.02",
			P,
			CLOSE,
			"That's all the plan you get [today|from me].",
			blunt(),
		],
		[
			"acquire.plan.guarded.close.03",
			F,
			CLOSE,
			"Ask our coaches where {he} fits. [They'll know before I do|They'll tell you in August].",
			diplo(),
		],
	]),
];
