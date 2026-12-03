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
			"The exit meetings in January, [our captains asked for the same thing|a lot of our players said the same thing]. {playerName} is [part of the answer|the answer to that].",
			{ ...diplo(), topic: "room" },
		],
		[
			"acquire.locker.candid.body.01",
			P,
			BODY,
			"Somebody's [losing snaps|going to lose snaps] because of this. That's [the idea|the point].",
			blunt(),
		],
		[
			"acquire.locker.candid.body.02",
			F,
			BODY,
			"Our veterans [asked us to be aggressive|wanted us to go get help]. [Hard to say no to that|We heard them].",
			{ ...diplo("gambler"), topic: "room" },
		],
		[
			"acquire.locker.candid.body.03",
			P,
			BODY,
			"Our room notices when we spend and it notices when we don't, and I'd rather hear about it for spending, because explaining why we didn't is a worse conversation in December.",
			blunt(),
		],
		[
			"acquire.locker.candid.close.01",
			P,
			CLOSE,
			"Now it's on us. On {him} a little, too.",
			blunt(),
		],
		["acquire.locker.candid.close.02", P, CLOSE, "Our {guys} get it.", blunt()],
		[
			"acquire.locker.candid.close.03",
			F,
			CLOSE,
			"[A couple of our veterans|A few of our vets] texted me before I got off the phone.",
			diplo(),
		],
	]),
	...group(ACQUIRE, "lockerRoom", false, [
		[
			"acquire.locker.guarded.lead.01",
			F,
			LEAD,
			"{playerName} [walks in|comes in] like everybody else. Gets a locker and a playbook, [same as the rookies|same as the undrafted kid].",
			blunt(),
		],
		[
			"acquire.locker.guarded.lead.03",
			F,
			LEAD,
			"Don't read anything into it for our {positionRoom}. [We wanted another body there|We added depth], and [that's it|that's the whole move].",
			diplo(),
		],
		[
			"acquire.locker.guarded.body.01",
			P,
			BODY,
			"[Snaps are earned|Snaps get earned] [in practice|on Wednesdays] [around here|in this building].",
			blunt(),
		],
		[
			"acquire.locker.guarded.body.02",
			F,
			BODY,
			"The room isn't reading into it. That's [more of a media thing|a you guys thing].",
			diplo(),
		],
		[
			"acquire.locker.guarded.body.03",
			F,
			BODY,
			"Our captains handle the room. [They don't need me in there|I stay out of it].",
			{ ...diplo(), topic: "room" },
		],

		[
			"acquire.locker.guarded.close.02",
			P,
			CLOSE,
			"[Tape on the nameplate for now|No nameplate yet]. The equipment staff will get to it.",
			blunt(),
		],
		[
			"acquire.locker.guarded.close.03",
			F,
			CLOSE,
			"The room will sort it out. [It always does|Rooms usually do].",
			{ ...diplo(), topic: "room" },
		],
	]),
];
