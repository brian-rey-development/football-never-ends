import type { QuoteFrame } from "../schema.ts";
import { ACQUIRE, blunt, BODY, CLOSE, diplo, F, group, P } from "../build.ts";

export const FRAMES: readonly QuoteFrame[] = [
	...group(ACQUIRE, "praisePlayer", true, [
		[
			"acquire.praise.candid.body.01",
			P,
			BODY,
			"{He}'s [already spending time with the staff|been getting familiar with the building]. Our [younger players|veterans] [will appreciate that|will get a feel for that].",
			blunt(),
		],
		[
			"acquire.praise.candid.body.02",
			F,
			BODY,
			"We spoke with [several coaches|people who had worked with the player] about {him}, [and the feedback was consistent|and they spoke highly of the player's preparation].",
			blunt(),
		],
		[
			"acquire.praise.candid.body.03",
			P,
			BODY,
			"Finishes [the assignment|the rep]. [I value that|That's important to us] because some [plays require a second effort|of the best work happens away from the ball].",
			blunt("traditionalist"),
		],
		[
			"acquire.praise.candid.close.01",
			P,
			CLOSE,
			"I'm glad {he}'s here. [We've followed this player for a while|We felt strongly about getting this done].",
			diplo(),
		],
		[
			"acquire.praise.candid.close.02",
			F,
			CLOSE,
			"Good football player. [We liked the person too|The background work was very positive].",
			blunt(),
		],
		[
			"acquire.praise.candid.close.03",
			F,
			CLOSE,
			"Watch how the player competes [late in games|when the team needs a play]. That's what we liked.",
			diplo(),
		],
	]),
	...group(ACQUIRE, "praisePlayer", false, [
		[
			"acquire.praise.guarded.body.01",
			P,
			BODY,
			"Where {he} lines up is [a coaching decision|up to the coaching staff]. I'll leave that to them.",
			diplo(),
		],
		[
			"acquire.praise.guarded.body.02",
			F,
			BODY,
			"{He} hasn't [practiced with the team|had much time with the staff] yet. [Give it a little time|We'll know more soon enough].",
			blunt(),
		],
		[
			"acquire.praise.guarded.body.03",
			F,
			BODY,
			"We want to see {him} in a competitive setting. [The film was encouraging|We liked what we saw on film].",
			{ ...blunt("traditionalist"), joke: true },
		],
		[
			"acquire.praise.guarded.body.04",
			P,
			BODY,
			"[One thing I appreciated|Something that stood out] was how eager the player was to get started with the coaches.",
			diplo(),
		],
		[
			"acquire.praise.guarded.close.01",
			P,
			CLOSE,
			"{He}'ll [have to earn the reps|have a chance to earn playing time], just like everybody else.",
			blunt(),
		],
		[
			"acquire.praise.guarded.close.02",
			P,
			CLOSE,
			"We'll have a better idea by [the first padded practice|the time we're into camp].",
			diplo(),
		],
		[
			"acquire.praise.guarded.close.03",
			F,
			CLOSE,
			"We liked the tape. [Let's get the player on the field|Now we've got to see how it translates here].",
			blunt(),
		],
	]),
];
