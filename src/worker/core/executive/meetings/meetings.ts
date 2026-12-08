import type {
	MeetingCounterpart,
	MeetingOptions,
	MeetingRefusal,
	MeetingRequest,
	MeetingResult,
	MeetingRow,
	MeetingTopic,
	MeetingTopicOption,
	RelationshipWord,
} from "../../../../common/meetingsTypes.ts";
import { MAX_LEVEL } from "@fne/football";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { updateExecutive } from "../kernel/store.ts";
import { isCoordinator } from "../kernel/roles.ts";
import { relationship, type MemoryClock } from "../kernel/memory.ts";
import { applyTeamEffect } from "./apply.ts";
import { approachBlockOf, blockOf } from "./blocks.ts";
import {
	loadMeetingContext,
	ownerMoodTotal,
	type LoadedWorld,
} from "./context.ts";
import { describeEffect } from "./effects.ts";
import { historyOf } from "./history.ts";
import { resolveMeeting, type Resolved } from "./resolve.ts";
import {
	APPROACHES_BY_TOPIC,
	EXPENSE_CHOICES,
	FOCUS_CHOICES,
	OFFENSE_CHOICES,
	TOPICS_BY_COUNTERPART,
	TOPIC_SPECS,
} from "./spec.ts";
import { isInvalid, parseRequest, validateRequest } from "./validate.ts";
import { relationshipWord } from "./words.ts";
import { openTenureOf } from "../kernel/tenure.ts";

export type MeetingRun = {
	result: MeetingResult;
	// An owner who agreed to let the head coach go leaves the firing to the caller
	fireCoach: boolean;
};

const refused = (reason: MeetingRefusal): MeetingRun => ({
	result: { ok: false, reason },
	fireCoach: false,
});

// The people a user can meet are the owner and head coach of the user's team and the GM of any other team
const counterpartOf = (person: Executive) => {
	const open = openTenureOf(person);
	if (open === undefined || isCoordinator(person)) {
		return undefined;
	}
	const mine = open.tid === g.get("userTid");
	if (person.role === "gm") {
		return mine ? undefined : person.role;
	}
	return mine ? person.role : undefined;
};

const wordFor = async (
	person: Executive,
	now: MemoryClock,
): Promise<RelationshipWord> =>
	relationshipWord({
		relationship: relationship(person.memories, now),
		...(person.role === "owner" ? { ownerMood: await ownerMoodTotal() } : {}),
	});

const toResult = async (
	resolved: Resolved,
	now: MemoryClock,
): Promise<MeetingResult> => ({
	ok: true,
	outcome: resolved.outcome,
	line: resolved.line,
	...(resolved.effect === undefined
		? {}
		: {
				effect: describeEffect(resolved.effect, {
					season: now.season,
					phase: g.get("phase"),
				}),
			}),
	...(resolved.stance === undefined ? {} : { stance: resolved.stance }),
	relationship: await wordFor(resolved.next, now),
});

const knownOf = (role: MeetingCounterpart, world: LoadedWorld) => ({
	role,
	...(world.currentFocus === undefined
		? {}
		: { currentFocus: world.currentFocus }),
	...(world.ctx.playerPid === undefined
		? {}
		: { playerPid: world.ctx.playerPid }),
});

const prepare = async (raw: unknown) => {
	const parsed = parseRequest(raw);
	if (isInvalid(parsed)) {
		return parsed;
	}
	const person = await idb.cache.executives.get(parsed.eid);
	if (person === undefined) {
		return "unknownPerson" as const;
	}
	const role = counterpartOf(person);
	if (role === undefined) {
		return "notYours" as const;
	}
	const world = await loadMeetingContext(person, parsed);
	if (world === undefined) {
		return "unknownPerson" as const;
	}
	return (
		validateRequest(person, parsed, knownOf(role, world)) ?? {
			request: parsed,
			world,
		}
	);
};

type Prepared = { request: MeetingRequest; world: LoadedWorld };

const write = async (prepared: Prepared) => {
	let outcome: ReturnType<typeof resolveMeeting> | undefined;
	await updateExecutive(prepared.request.eid, (fresh) => {
		if (isCoordinator(fresh)) {
			return undefined;
		}
		outcome = resolveMeeting(fresh, prepared.request, prepared.world.ctx);
		return outcome.ok ? outcome.resolved.next : undefined;
	});
	return outcome;
};

export const runMeeting = async (raw: unknown): Promise<MeetingRun> => {
	const prepared = await prepare(raw);
	if (typeof prepared === "string") {
		return refused(prepared);
	}
	const outcome = await write(prepared);
	if (outcome === undefined) {
		return refused("unknownPerson");
	}
	if (!outcome.ok) {
		return refused(outcome.reason);
	}
	const { resolved } = outcome;
	await applyTeamEffect(resolved.effect);
	return {
		result: await toResult(resolved, {
			season: prepared.world.ctx.season,
			week: prepared.world.ctx.week,
		}),
		fireCoach: resolved.effect?.kind === "fireCoach",
	};
};

const choicesOf = (
	person: Executive,
	topic: keyof typeof TOPIC_SPECS,
	world: LoadedWorld,
) => {
	const kind = TOPIC_SPECS[topic].choice;
	if (kind === "expense") {
		return EXPENSE_CHOICES.filter(
			(expense) => world.ctx.block.budgetLevels[expense] < MAX_LEVEL,
		);
	}
	if (kind === "focus") {
		return FOCUS_CHOICES.filter((focus) => focus !== world.currentFocus);
	}
	return kind === "offense" && person.role === "coach"
		? OFFENSE_CHOICES.filter((scheme) => scheme !== person.scheme.offense)
		: undefined;
};

// Approaches the counterpart will not hear, with the reason, and for the coach's job the record the owner judges by
const approachFactsOf = (topic: MeetingTopic, world: LoadedWorld) => {
	const blocks = Object.fromEntries(
		APPROACHES_BY_TOPIC[topic].flatMap((approach) => {
			const block = approachBlockOf(topic, approach, world.ctx.block);
			return block === undefined ? [] : [[approach, block]];
		}),
	);
	const { coachCase } = world.ctx.block;
	return {
		...(Object.keys(blocks).length === 0 ? {} : { approachBlocks: blocks }),
		...(topic === "coachJob" && coachCase ? { coachCase } : {}),
	};
};

const optionFor =
	(person: Executive, world: LoadedWorld) =>
	(topic: keyof typeof TOPIC_SPECS): MeetingTopicOption => {
		const now = { season: world.ctx.season, week: world.ctx.week };
		const reason = blockOf(person, topic, world.ctx.block, now);
		const choices = choicesOf(person, topic, world);
		return {
			topic,
			approaches: [...APPROACHES_BY_TOPIC[topic]],
			...(choices === undefined ? {} : { choices }),
			...(topic === "askPlayer" ? { needsPlayer: true as const } : {}),
			available: reason === undefined,
			...(reason === undefined ? {} : { reason }),
			...approachFactsOf(topic, world),
		};
	};

const optionsOf = async (
	person: Executive,
	role: MeetingCounterpart,
	world: LoadedWorld,
): Promise<MeetingOptions> => ({
	eid: person.eid,
	role,
	relationship: await wordFor(person, {
		season: world.ctx.season,
		week: world.ctx.week,
	}),
	topics: TOPICS_BY_COUNTERPART[role].map(optionFor(person, world)),
	last: historyOf(person)[0],
});

export const loadOptions = async (
	eid: number,
): Promise<MeetingOptions | undefined> => {
	const person = await idb.cache.executives.get(eid);
	const role = person === undefined ? undefined : counterpartOf(person);
	if (person === undefined || role === undefined) {
		return undefined;
	}
	const world = await loadMeetingContext(person);
	return world === undefined ? undefined : optionsOf(person, role, world);
};

export const loadHistory = async (eid: number): Promise<MeetingRow[]> => {
	const person = await idb.cache.executives.get(eid);
	return person === undefined ? [] : historyOf(person);
};
