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
	...group(ACQUIRE, "lockerRoom", true, [
		[
			"acquire.locker.candid.lead.01",
			F,
			LEAD,
			"In our exit interviews, [the players identified an area we needed help in|the veterans gave us some consistent feedback]. {playerName} is [one way we're addressing that|part of our response to that].",
			{ ...diplo(), topic: "room" },
		],
		[
			"acquire.locker.candid.body.01",
			P,
			BODY,
			"Someone could [lose playing time|see a smaller role] because of this. [We needed that competition|That's part of improving the team].",
			blunt(),
		],
		[
			"acquire.locker.candid.body.02",
			F,
			BODY,
			"Our veterans [wanted us to get some help|made it clear they wanted more competition]. [We took that seriously|We listened].",
			{ ...diplo("gambler"), topic: "room" },
		],
		[
			"acquire.locker.candid.body.03",
			P,
			BODY,
			"Our players want to know we're doing everything we can to improve. I felt this was an opportunity we couldn't pass up.",
			blunt(),
		],
		[
			"acquire.locker.candid.close.01",
			P,
			CLOSE,
			"We've got to give {him} a fair opportunity to settle in.",
			blunt(),
		],
		[
			"acquire.locker.candid.close.02",
			P,
			CLOSE,
			"Our {guys} understand what we're trying to accomplish.",
			blunt(),
		],
		[
			"acquire.locker.candid.close.03",
			F,
			CLOSE,
			"[Several of our veterans|A few of our players] have already reached out to welcome the new addition.",
			diplo(),
		],
	]),
	...group(ACQUIRE, "lockerRoom", false, [
		[
			"acquire.locker.guarded.lead.01",
			F,
			LEAD,
			"{playerName} [will get the same opportunity|has to come in and compete] as everybody else. [Nobody gets special treatment|That's how we handle every addition].",
			blunt(),
		],
		[
			"acquire.locker.guarded.lead.03",
			F,
			LEAD,
			"This isn't a statement about anyone in our {positionRoom}. [We wanted more depth|We wanted more competition], and [that's what we've added|that's what this move accomplishes].",
			diplo(),
		],
		[
			"acquire.locker.guarded.body.01",
			P,
			BODY,
			"[Everybody's got to compete|Playing time is earned] [every day|in practice] [around here|in this organization].",
			blunt(),
		],
		[
			"acquire.locker.guarded.body.02",
			F,
			BODY,
			"I don't think the players view it that way. That's [an outside perception|something being discussed outside the building].",
			diplo(),
		],
		[
			"acquire.locker.guarded.body.03",
			F,
			BODY,
			"Our captains know how to handle the group. [I trust them with that|They've done a good job with that].",
			{ ...diplo(), topic: "room" },
		],

		[
			"acquire.locker.guarded.close.02",
			P,
			CLOSE,
			"[Let's get through a team meeting|Let's get everybody in the building] before we start talking about relationships. That takes time.",
			blunt(),
		],
		[
			"acquire.locker.guarded.close.03",
			F,
			CLOSE,
			"The players will work through it. [I trust that group|We've got a good group in there].",
			{ ...diplo(), topic: "room" },
		],
	]),
];
