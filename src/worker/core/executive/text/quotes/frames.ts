import type { QuoteFrame } from "./frames/schema.ts";
import { FRAMES as ACQUIRE_DODGE } from "./frames/acquire/dodge.ts";
import { FRAMES as ACQUIRE_LOCKER_ROOM } from "./frames/acquire/lockerRoom.ts";
import { FRAMES as ACQUIRE_PRAISE_PLAYER } from "./frames/acquire/praisePlayer.ts";
import { FRAMES as ACQUIRE_TALK_PLAN } from "./frames/acquire/talkPlan.ts";
import { FRAMES as ANY_AFTERMATH } from "./frames/any/aftermath.ts";
import { FRAMES as DEADLINE_DODGE } from "./frames/deadline/dodge.ts";
import { FRAMES as DEADLINE_JUSTIFY_PRICE } from "./frames/deadline/justifyPrice.ts";
import { FRAMES as DEADLINE_LOCKER_ROOM } from "./frames/deadline/lockerRoom.ts";
import { FRAMES as DEADLINE_PRAISE_PLAYER } from "./frames/deadline/praisePlayer.ts";
import { FRAMES as DEADLINE_TALK_PLAN } from "./frames/deadline/talkPlan.ts";
import { FRAMES as DRAFT_DODGE } from "./frames/draft/dodge.ts";
import { FRAMES as DRAFT_JUSTIFY_PRICE } from "./frames/draft/justifyPrice.ts";
import { FRAMES as DRAFT_LOCKER_ROOM } from "./frames/draft/lockerRoom.ts";
import { FRAMES as DRAFT_PRAISE_PLAYER } from "./frames/draft/praisePlayer.ts";
import { FRAMES as DRAFT_TALK_PLAN } from "./frames/draft/talkPlan.ts";
import { FRAMES as LATE_DODGE } from "./frames/late/dodge.ts";
import { FRAMES as LATE_PRAISE_PLAYER } from "./frames/late/praisePlayer.ts";
import { FRAMES as SEASON_DODGE } from "./frames/season/dodge.ts";
import { FRAMES as SEASON_JUSTIFY_PRICE } from "./frames/season/justifyPrice.ts";
import { FRAMES as SEASON_LOCKER_ROOM } from "./frames/season/lockerRoom.ts";
import { FRAMES as SEASON_PRAISE_PLAYER } from "./frames/season/praisePlayer.ts";
import { FRAMES as SEASON_TALK_PLAN } from "./frames/season/talkPlan.ts";
import { FRAMES as SIGNING_DODGE } from "./frames/signing/dodge.ts";
import { FRAMES as SIGNING_JUSTIFY_PRICE } from "./frames/signing/justifyPrice.ts";
import { FRAMES as SIGNING_LOCKER_ROOM } from "./frames/signing/lockerRoom.ts";
import { FRAMES as SIGNING_PRAISE_PLAYER } from "./frames/signing/praisePlayer.ts";
import { FRAMES as SIGNING_TALK_PLAN } from "./frames/signing/talkPlan.ts";
import { FRAMES as TRADE_ABOUT_PARTNER } from "./frames/trade/aboutPartner.ts";
import { FRAMES as TRADE_DODGE } from "./frames/trade/dodge.ts";
import { FRAMES as TRADE_JUSTIFY_PRICE } from "./frames/trade/justifyPrice.ts";
import { FRAMES as TRADE_LOCKER_ROOM } from "./frames/trade/lockerRoom.ts";
import { FRAMES as TRADE_PRAISE_PLAYER } from "./frames/trade/praisePlayer.ts";
import { FRAMES as TRADE_TALK_PLAN } from "./frames/trade/talkPlan.ts";

export * from "./frames/schema.ts";
// The schema keeps its own lists so the import tool can load it without the
// game's types, and these fail to compile when the lists drift.
const ALL_FRAMES: readonly QuoteFrame[] = [
	...TRADE_JUSTIFY_PRICE,
	...ACQUIRE_PRAISE_PLAYER,
	...TRADE_PRAISE_PLAYER,
	...ACQUIRE_TALK_PLAN,
	...TRADE_TALK_PLAN,
	...ACQUIRE_DODGE,
	...TRADE_DODGE,
	...ACQUIRE_LOCKER_ROOM,
	...TRADE_LOCKER_ROOM,
	...TRADE_ABOUT_PARTNER,
	...DRAFT_JUSTIFY_PRICE,
	...DRAFT_PRAISE_PLAYER,
	...DRAFT_TALK_PLAN,
	...DRAFT_DODGE,
	...DRAFT_LOCKER_ROOM,
	...DEADLINE_JUSTIFY_PRICE,
	...LATE_PRAISE_PLAYER,
	...DEADLINE_PRAISE_PLAYER,
	...DEADLINE_TALK_PLAN,
	...DEADLINE_DODGE,
	...LATE_DODGE,
	...DEADLINE_LOCKER_ROOM,
	...SEASON_JUSTIFY_PRICE,
	...SEASON_PRAISE_PLAYER,
	...SEASON_TALK_PLAN,
	...SEASON_DODGE,
	...SEASON_LOCKER_ROOM,
	...SIGNING_JUSTIFY_PRICE,
	...SIGNING_PRAISE_PLAYER,
	...SIGNING_TALK_PLAN,
	...SIGNING_DODGE,
	...SIGNING_LOCKER_ROOM,
	...ANY_AFTERMATH,
];

const poolKey = (occasion: string, intent: string) => `${occasion}|${intent}`;

// An imported batch replaces its whole pool, so a hand-written frame shared
// between occasions (the acquire and late modules) leaves that pool too.
const withoutReplacedPools = (frames: readonly QuoteFrame[]) => {
	const replaced = new Set(
		frames
			.filter((frame) => frame.imported)
			.flatMap((frame) =>
				frame.occasions.map((occ) => poolKey(occ, frame.intent)),
			),
	);
	return frames.flatMap((frame) => {
		const occasions = frame.imported
			? frame.occasions
			: frame.occasions.filter(
					(occ) => !replaced.has(poolKey(occ, frame.intent)),
				);
		return occasions.length === 0 ? [] : [{ ...frame, occasions }];
	});
};

export const QUOTE_FRAMES: readonly QuoteFrame[] =
	withoutReplacedPools(ALL_FRAMES);
