import type { QuoteFrame } from "../schema.ts";
import { ACQUIRE, blunt, BODY, CLOSE, diplo, F, group, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(ACQUIRE, "talkPlan", true, [
		[
			"acquire.plan.candid.body.01",
			P,
			BODY,
			"We're going to keep working. [There are still opportunities out there|We're still looking at a few things].",
			blunt("opportunist"),
		],
		[
			"acquire.plan.candid.body.02",
			P,
			BODY,
			"This move is about helping the team [we've got right now|we have this season], while keeping the longer-term picture in mind.",
			blunt("gambler"),
		],
		[
			"acquire.plan.candid.close.01",
			P,
			CLOSE,
			"Our priorities haven't changed since [the start of the offseason|we put our plan together].",
			blunt(),
		],
		[
			"acquire.plan.candid.close.02",
			F,
			CLOSE,
			"If another opportunity makes sense, [we'll pursue it|we'll see what it takes to get it done].",
			diplo("opportunist"),
		],
		[
			"acquire.plan.candid.close.03",
			P,
			CLOSE,
			"[We're always listening|We'll keep taking calls]. That doesn't mean we're making another move.",
			blunt("opportunist"),
		],
	]),
	...group(ACQUIRE, "talkPlan", false, [
		[
			"acquire.plan.guarded.body.01",
			P,
			BODY,
			"We'll deal with next year [when the time comes|when we're through this season].",
			diplo(),
		],
		[
			"acquire.plan.guarded.body.02",
			F,
			BODY,
			"Every team's looking at ways to improve. Our list stays [in the personnel department|within the organization].",
			blunt(),
		],
		[
			"acquire.plan.guarded.body.03",
			P,
			BODY,
			"[We've got a long-term plan|We know where we're trying to go]. Right now, we're focused on improving this roster.",
			blunt(),
		],
		[
			"acquire.plan.guarded.body.04",
			F,
			BODY,
			"I'm not going to [lay out our entire offseason|announce what we're planning to do next].",
			diplo(),
		],
		[
			"acquire.plan.guarded.close.01",
			P,
			CLOSE,
			"[We'll address that later|We'll have more to say at the appropriate time], [when there's something to discuss|once we've made those decisions].",
			diplo(),
		],
		[
			"acquire.plan.guarded.close.02",
			P,
			CLOSE,
			"That's as much of the plan as I'm going to share [today|at this point].",
			blunt(),
		],
		[
			"acquire.plan.guarded.close.03",
			F,
			CLOSE,
			"The coaches will determine where {he} fits. [They need some practice time first|We'll let them work through that].",
			diplo(),
		],
	]),
];
