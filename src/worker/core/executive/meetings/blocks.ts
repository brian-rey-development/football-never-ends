import { MAX_LEVEL } from "@fne/football";
import type {
	BudgetExpense,
	MeetingApproach,
	MeetingBlock,
	MeetingChoice,
	MeetingCoachCase,
	MeetingTopic,
} from "../../../../common/meetingsTypes.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { relationship, type MemoryClock } from "../kernel/memory.ts";
import { isDraftPhase, tradeWindowClosed } from "./spec.ts";

export const OWNER_MEETINGS_PER_SEASON = 2;
// A relationship below this is a grievance worth smoothing over, and anything warmer has nothing to mend
const GRIEVANCE_BELOW = -0.1;

export type BlockContext = {
	phase: Phase;
	budgetOn: boolean;
	budgetLevels: Record<BudgetExpense, number>;
	// No owner is judging the user yet, or God Mode is on
	noPressure: boolean;
	hasYoungPlayer: boolean;
	hasCoach: boolean;
	coachCase?: MeetingCoachCase;
};

const fireBlock = (coachCase: MeetingCoachCase | undefined) => {
	if (coachCase?.isNew) {
		return "coachNew" as const;
	}
	return coachCase?.winning ? ("coachWinning" as const) : undefined;
};

// An approach the owner will not entertain at all, whatever the mood, so the dialog can say why before the meeting is held
export const approachBlockOf = (
	topic: MeetingTopic,
	approach: MeetingApproach | undefined,
	ctx: BlockContext,
): MeetingBlock | undefined =>
	topic === "coachJob" && approach === "fire"
		? fireBlock(ctx.coachCase)
		: undefined;

const meetingsOf = (person: Executive) =>
	person.memories.filter((m) => m.kind === "meeting" && m.meeting);

const thisSeason = (person: Executive, now: MemoryClock) =>
	meetingsOf(person).filter((m) => m.season === now.season);

const budgetBlock = (
	ctx: BlockContext,
	choice: MeetingChoice | undefined,
): MeetingBlock | undefined => {
	if (!ctx.budgetOn) {
		return "budgetOff";
	}
	const open = (["coaching", "facilities"] as const).filter(
		(expense) =>
			(choice === undefined || choice === expense) &&
			ctx.budgetLevels[expense] < MAX_LEVEL,
	);
	return open.length === 0 ? "budgetMaxed" : undefined;
};

const grantedPatience = (person: Executive, now: MemoryClock) =>
	thisSeason(person, now).some(
		(m) =>
			m.meeting!.topic === "patience" &&
			(m.meeting!.outcome === "agreed" ||
				m.meeting!.outcome === "agreedReluctantly"),
	);

const topicBlock = (
	person: Executive,
	topic: MeetingTopic,
	ctx: BlockContext,
	now: MemoryClock,
	choice: MeetingChoice | undefined,
): MeetingBlock | undefined => {
	switch (topic) {
		case "budget":
			return budgetBlock(ctx, choice);
		case "patience":
			if (ctx.noPressure) {
				return "noPressure";
			}
			return grantedPatience(person, now) ? "alreadyGranted" : undefined;
		case "coachJob":
			return ctx.hasCoach ? undefined : "noCoach";
		case "youngPlayer":
			return ctx.hasYoungPlayer ? undefined : "noYoungPlayer";
		case "tradeTalks":
			return tradeWindowClosed(ctx.phase) ? "tradeWindowClosed" : undefined;
		case "grievance": {
			const rel = relationship(person.memories, now);
			return rel !== undefined && rel < GRIEVANCE_BELOW
				? undefined
				: "noGrievance";
		}
		default:
			return undefined;
	}
};

const metThisWeek = (person: Executive, now: MemoryClock) =>
	meetingsOf(person).some(
		(m) => m.season === now.season && m.week === now.week,
	);

const personBlock = (
	person: Executive,
	ctx: BlockContext,
	now: MemoryClock,
): MeetingBlock | undefined => {
	if (isDraftPhase(ctx.phase)) {
		return "draftPhase";
	}
	if (metThisWeek(person, now)) {
		return "metThisWeek";
	}
	if (
		person.role === "owner" &&
		thisSeason(person, now).length >= OWNER_MEETINGS_PER_SEASON
	) {
		return "ownerLimit";
	}
	return undefined;
};

export const blockOf = (
	person: Executive,
	topic: MeetingTopic,
	ctx: BlockContext,
	now: MemoryClock,
	choice?: MeetingChoice,
	approach?: MeetingApproach,
): MeetingBlock | undefined =>
	personBlock(person, ctx, now) ??
	topicBlock(person, topic, ctx, now, choice) ??
	approachBlockOf(topic, approach, ctx);
