import type { QuoteFrame } from "../schema.ts";
import { ACQUIRE, blunt, BODY, CLOSE, diplo, F, group, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(ACQUIRE, "praisePlayer", true, [
		[
			"acquire.praise.candid.body.01",
			P,
			BODY,
			"{He}'s in the building [before six|at six in the morning]. Our [young players|rookies] [will notice|are going to notice].",
			blunt(),
		],
		[
			"acquire.praise.candid.body.02",
			F,
			BODY,
			"Called [four|five] people who coached {him}, [and every one of them|and all of them] said the same thing before I finished the question, one of them from a golf course in the rain.",
			blunt(),
		],
		[
			"acquire.praise.candid.body.03",
			P,
			BODY,
			"Finishes [plays|every play]. [You'd be surprised|It's rarer than you'd think] how many [don't|players don't].",
			blunt("traditionalist"),
		],
		[
			"acquire.praise.candid.close.01",
			P,
			CLOSE,
			"Glad {he}'s here. [Been on our list a long time|Took us long enough].",
			diplo(),
		],
		[
			"acquire.praise.candid.close.02",
			F,
			CLOSE,
			"Good player. Good person. [Not always both|You don't always get both].",
			blunt(),
		],
		[
			"acquire.praise.candid.close.03",
			F,
			CLOSE,
			"Watch the fourth quarters [this fall|in October]. You'll see it.",
			diplo(),
		],
	]),
	...group(ACQUIRE, "praisePlayer", false, [
		[
			"acquire.praise.guarded.body.01",
			P,
			BODY,
			"Where {he} lines up is [our coordinators' call|up to our coordinators], not mine.",
			diplo(),
		],
		[
			"acquire.praise.guarded.body.02",
			F,
			BODY,
			"{He} hasn't [sat in|been to] a meeting yet. [Ask me after the first week|Ask me in a month].",
			blunt(),
		],
		[
			"acquire.praise.guarded.body.03",
			F,
			BODY,
			"We'll see {him} in pads first. [Everybody looks good in shorts|Everybody looks good in a T-shirt].",
			{ ...blunt("traditionalist"), joke: true },
		],
		[
			"acquire.praise.guarded.body.04",
			P,
			BODY,
			"[I'll give you one thing|I'll say this much], the kid asked for the playbook before the physical.",
			diplo(),
		],
		[
			"acquire.praise.guarded.close.01",
			P,
			CLOSE,
			"{He}'ll [earn it|have to earn it], same as everybody.",
			blunt(),
		],
		[
			"acquire.praise.guarded.close.02",
			P,
			CLOSE,
			"We'll know more by [the first padded practice|the second week of camp].",
			diplo(),
		],
		[
			"acquire.praise.guarded.close.03",
			F,
			CLOSE,
			"Good tape. [Now we see it in our building|Now let's see it here].",
			blunt(),
		],
	]),
];
