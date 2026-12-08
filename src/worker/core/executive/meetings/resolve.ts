import type {
	BudgetExpense,
	MeetingCounterpart,
	MeetingOutcome,
	MeetingRefusal,
	MeetingRequest,
	PlayerStance,
} from "../../../../common/meetingsTypes.ts";
import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";
import type { MeetingPerson } from "../kernel/roles.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { recordMemory, relationship } from "../kernel/memory.ts";
import { blockOf, type BlockContext } from "./blocks.ts";
import { applyToPerson, effectOf, type MeetingEffect } from "./effects.ts";
import { FOCUS_PHRASE, SCHEME_PHRASE } from "./phrases.ts";
import {
	acceptance,
	approachSpec,
	decideOutcome,
	isAgreed,
	feelingFor,
	type Signals,
} from "./outcome.ts";
import { signalsFor, type MeetingFacts } from "./signals.ts";
import { meetingRng } from "../kernel/rng.ts";
import { phaseGroup, TOPIC_CODE, TOPIC_SPECS } from "./spec.ts";
import { renderLine, type LineFacts } from "./text.ts";

// Everything about the world a meeting reads, gathered before the person is read so the write itself stays synchronous
export type MeetingContext = {
	seed: number;
	season: number;
	week: number;
	phase: Phase;
	facts: MeetingFacts;
	lineFacts: LineFacts;
	block: BlockContext;
	expenseRanks: Record<BudgetExpense, string>;
	// What a GM would say about the player the user asked about
	stance?: PlayerStance;
	playerPid?: number;
};

export type Resolved = {
	outcome: MeetingOutcome;
	line: string;
	stance?: PlayerStance;
	effect: MeetingEffect | undefined;
	next: MeetingPerson;
};

const roleOf = (person: MeetingPerson): MeetingCounterpart => person.role;

const lineFactsFor = (request: MeetingRequest, ctx: MeetingContext) => {
	const facts: LineFacts = { ...ctx.lineFacts };
	const { choice } = request;
	if (choice === "coaching" || choice === "facilities") {
		facts.expense = choice;
		facts.rank = ctx.expenseRanks[choice];
	} else if (choice !== undefined && choice in FOCUS_PHRASE) {
		facts.focus = FOCUS_PHRASE[choice as keyof typeof FOCUS_PHRASE];
	} else if (choice !== undefined && choice in SCHEME_PHRASE) {
		facts.scheme = SCHEME_PHRASE[choice as keyof typeof SCHEME_PHRASE];
	}
	return facts;
};

const formOf = (facts: MeetingFacts) =>
	facts.winPct === undefined
		? undefined
		: facts.winPct >= 0.5
			? ("winning" as const)
			: ("losing" as const);

const memoryOf = (
	request: MeetingRequest,
	outcome: MeetingOutcome,
	line: string,
	ctx: MeetingContext,
): ExecutiveMemory => {
	const spec = TOPIC_SPECS[request.topic];
	const stake = approachSpec(request.topic, request.approach)!.stake;
	return {
		kind: "meeting",
		season: ctx.season,
		week: ctx.week,
		...feelingFor(outcome, stake, spec.warmth),
		pids: ctx.playerPid === undefined ? [] : [ctx.playerPid],
		dpids: [],
		meeting: {
			topic: request.topic,
			approach: request.approach,
			outcome,
			line,
			...(request.choice === undefined ? {} : { choice: request.choice }),
		},
	};
};

const outcomeFor = (
	person: MeetingPerson,
	request: MeetingRequest,
	ctx: MeetingContext,
	rng: () => number,
) => {
	const now = { season: ctx.season, week: ctx.week };
	const signals: Signals = signalsFor(person, ctx.facts, now);
	const p = acceptance({
		topic: request.topic,
		approach: request.approach,
		...(request.choice === undefined ? {} : { choice: request.choice }),
		signals,
		archetype: person.archetype,
		phase: phaseGroup(ctx.phase),
	});
	const stake = approachSpec(request.topic, request.approach)!.stake;
	const rel = relationship(person.memories, now) ?? 0;
	return decideOutcome(p, rng(), stake, rel);
};

const spokenStance = (
	request: MeetingRequest,
	outcome: MeetingOutcome,
	ctx: MeetingContext,
) =>
	request.topic === "askPlayer" && isAgreed(outcome) ? ctx.stance : undefined;

const lineFor = (
	person: MeetingPerson,
	request: MeetingRequest,
	outcome: MeetingOutcome,
	ctx: MeetingContext,
	rng: () => number,
) => {
	const form = formOf(ctx.facts);
	const stance = spokenStance(request, outcome, ctx);
	return renderLine({
		counterpart: roleOf(person),
		topic: request.topic,
		outcome,
		approach: request.approach,
		archetype: person.archetype,
		facts: lineFactsFor(request, ctx),
		...(form === undefined ? {} : { form }),
		...(stance === undefined ? {} : { stance }),
		...(person.role === "gm" ? { voice: person.voice } : {}),
		rng,
	});
};

const settle = (
	person: MeetingPerson,
	request: MeetingRequest,
	outcome: MeetingOutcome,
	line: string,
	ctx: MeetingContext,
) => {
	const now = { season: ctx.season, week: ctx.week };
	const effect = effectOf({ ...request, outcome });
	const memory = memoryOf(request, outcome, line, ctx);
	const recorded = {
		...person,
		memories: recordMemory(person.memories, memory, now),
	};
	return { effect, next: applyToPerson(recorded, effect) };
};

export const resolveMeeting = (
	person: MeetingPerson,
	request: MeetingRequest,
	ctx: MeetingContext,
): { ok: true; resolved: Resolved } | { ok: false; reason: MeetingRefusal } => {
	const now = { season: ctx.season, week: ctx.week };
	const reason = blockOf(
		person,
		request.topic,
		ctx.block,
		now,
		request.choice,
		request.approach,
	);
	if (reason !== undefined) {
		return { ok: false, reason };
	}
	const { season, week, seed } = ctx;
	const rng = meetingRng(
		seed,
		person.eid,
		season,
		week,
		TOPIC_CODE[request.topic],
	);
	const outcome = outcomeFor(person, request, ctx, rng);
	const line = lineFor(person, request, outcome, ctx, rng);
	const stance = spokenStance(request, outcome, ctx);
	const { effect, next } = settle(person, request, outcome, line, ctx);
	return {
		ok: true,
		resolved: {
			outcome,
			line,
			...(stance === undefined ? {} : { stance }),
			effect,
			next,
		},
	};
};
