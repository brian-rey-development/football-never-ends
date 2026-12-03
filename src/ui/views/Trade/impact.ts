import { signed, clamp } from "@fne/kernel";
import {
	type FootballTrade,
	type TradePlayer,
	GRADE_STEP,
} from "@fne/football";

export type ImpactPlayer = {
	pid: number;
	pos: string;
	ovr: number;
	range: readonly [number, number] | undefined;
};

export type PositionChange = {
	pos: string;
	before: ImpactPlayer | undefined;
	after: ImpactPlayer | undefined;
	steps: number;
};

export const MAX_STEPS = 4;

const best = (players: ImpactPlayer[] | undefined) =>
	players?.reduce<ImpactPlayer | undefined>(
		(top, p) => (top === undefined || p.ovr > top.ovr ? p : top),
		undefined,
	);

// A change is counted in grade steps of five points, so the bar never states a difference sharper than the scouts can
const stepsBetween = (
	before: ImpactPlayer | undefined,
	after: ImpactPlayer | undefined,
) => {
	if (before === undefined || after === undefined) {
		return before === undefined ? MAX_STEPS : -MAX_STEPS;
	}
	const steps = Math.round((after.ovr - before.ovr) / GRADE_STEP);
	return clamp(steps, -MAX_STEPS, MAX_STEPS);
};

const byPos = (players: ImpactPlayer[]) => Map.groupBy(players, (p) => p.pos);

// The best player at every position a deal touches, before and after it, from the whole roster
export const positionChanges = (
	roster: ImpactPlayer[],
	outgoingPids: readonly number[],
	incoming: ImpactPlayer[],
): PositionChange[] => {
	const staying = roster.filter((p) => !outgoingPids.includes(p.pid));
	const before = byPos(roster);
	const after = byPos([...staying, ...incoming]);
	const touched = new Set([
		...incoming.map((p) => p.pos),
		...roster.filter((p) => outgoingPids.includes(p.pid)).map((p) => p.pos),
	]);
	return [...touched]
		.map((pos) => {
			const [was, will] = [best(before.get(pos)), best(after.get(pos))];
			return { pos, before: was, after: will, steps: stepsBetween(was, will) };
		})
		.toSorted(
			(a, b) =>
				Math.abs(b.steps) - Math.abs(a.steps) || a.pos.localeCompare(b.pos),
		);
};

export const impactScore = (changes: PositionChange[]) =>
	changes.reduce((sum, change) => sum + change.steps, 0);

export const stepsText = (steps: number) => signed(steps * GRADE_STEP);

export const asImpact = (p: TradePlayer): ImpactPlayer => ({
	pid: p.pid,
	pos: p.pos,
	ovr: p.ovr.est,
	range: [p.ovr.lo, p.ovr.hi],
});

const included = (players: TradePlayer[]) => players.filter((p) => p.included);

// What the deal does to each team's depth chart, so the user sees both sides of it
export const dealImpact = (
	trade: Pick<FootballTrade, "user" | "other">,
): [PositionChange[], PositionChange[]] => {
	const going = included(trade.user);
	const coming = included(trade.other);
	const pids = (players: TradePlayer[]) => players.map((p) => p.pid);
	return [
		positionChanges(
			trade.user.map(asImpact),
			pids(going),
			coming.map(asImpact),
		),
		positionChanges(
			trade.other.map(asImpact),
			pids(coming),
			going.map(asImpact),
		),
	];
};
