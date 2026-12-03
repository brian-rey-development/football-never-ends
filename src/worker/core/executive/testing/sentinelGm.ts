import type {
	GmExecutive,
	ExecutiveArchetype,
	ExecutiveMemory,
	ExecutiveTraits,
	PositionGroup,
} from "../../../../common/executiveTypes.ts";
import { makeKitGm } from "./evidenceKit.ts";

// Test fixture. Every hidden value is an unusual float or a made up id, so a match in a payload cannot be a coincidence.

const ARCHETYPES: readonly ExecutiveArchetype[] = [
	"gambler",
	"draftBuilder",
	"accountant",
	"traditionalist",
	"opportunist",
];

const GROUPS: readonly PositionGroup[] = [
	"QB",
	"OL",
	"DL",
	"LB",
	"DB",
	"SKILL",
	"ST",
];

const FIRST_SEASON = 2020;
const BASE = 0.3;
const STEP = 0.000137;
const OFFSET = 0.0000007;

const odd = (eid: number, k: number) => BASE + (eid * 17 + k) * STEP + OFFSET;

const traitsFor = (eid: number): ExecutiveTraits => ({
	version: 1,
	winNow: odd(eid, 1),
	pickValue: odd(eid, 2),
	riskTolerance: odd(eid, 3),
	capDiscipline: odd(eid, 4),
	activity: odd(eid, 5),
	endowment: odd(eid, 6),
	candor: odd(eid, 7),
	positional: Object.fromEntries(
		GROUPS.map((group, i) => [group, odd(eid, 10 + i)]),
	) as Record<PositionGroup, number>,
});

const memory = (
	eid: number,
	kind: ExecutiveMemory["kind"],
	week: number,
	extra: Partial<ExecutiveMemory> = {},
): ExecutiveMemory => ({
	kind,
	season: FIRST_SEASON,
	week,
	intensity: odd(eid, 20 + week),
	valence: -odd(eid, 30 + week),
	pids: [],
	dpids: [],
	...extra,
});

export const sentinelGm = (eid: number, tid: number): GmExecutive => ({
	...makeKitGm(eid, [
		{ tid, start: { season: FIRST_SEASON, phase: 1, eventEid: 0 } },
	]),
	firstName: `First${eid}`,
	lastName: `Last${eid}`,
	archetype: ARCHETYPES[eid % ARCHETYPES.length]!,
	traits: traitsFor(eid),
	voice: {
		sentenceParts: 2,
		formality: odd(eid, 40),
		bluntness: odd(eid, 41),
		tics: [`sentinelTic${eid}A`, `sentinelTic${eid}B`],
		ticRate: odd(eid, 42),
	},
	memories: [
		memory(eid, "trade", 2, { pids: [11], dpids: [3], eventEid: 7 }),
		memory(eid, "rejectedOffer", 3),
		memory(eid, "injuredAfterTrade", 5, {
			pids: [11],
			aftermath: "the torn ACL",
			follow: { weeksLeft: 2, sent: [{ pid: 12, ovr: 61 }] },
		}),
		memory(eid, "outperformedAfterTrade", 9, { pids: [12], quoted: true }),
	],
	quotes: [
		{
			season: FIRST_SEASON,
			week: 4,
			occasion: "tradeCompleted",
			text: `Older quote ${eid}.`,
			frameIds: [`trade.justify.candid.lead.${eid}1`],
			eventEid: 7,
		},
		{
			season: FIRST_SEASON,
			week: 8,
			occasion: "signing",
			text: `Newer quote ${eid}.`,
			frameIds: [`signing.plain.lead.${eid}2`],
		},
	],
});
