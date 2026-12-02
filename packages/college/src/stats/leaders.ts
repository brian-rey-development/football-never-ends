import type { CollegeHonor, CollegeLeader, CollegeWeek } from "../types.ts";
import { LEADER_CATEGORIES } from "../awards/awards.ts";
import type { Person } from "./production.ts";
import { pidsWithStats } from "../season/weekRecord.ts";

type Totals = Map<number, Record<string, number>>;

const LEADERS_PER_CATEGORY = 10;

type Category = { category: string; keys: string[] };

const CATEGORIES: Category[] = LEADER_CATEGORIES.map(({ category, key }) => ({
	category,
	keys: [key].flat(),
}));

const valueOf = (stats: Record<string, number>, keys: string[]) => {
	let sum = 0;
	for (const key of keys) {
		sum += stats[key] ?? 0;
	}
	return sum;
};

const outranks = (value: number, pid: number, held: CollegeHonor) =>
	value > held.value || (value === held.value && pid < held.pid);

const honorOf = (p: Person, value: number): CollegeHonor => ({
	pid: p.pid,
	name: p.name,
	pos: p.pos,
	ctid: p.ctid,
	value,
});

const place = (best: CollegeHonor[], p: Person, value: number) => {
	const full = best.length === LEADERS_PER_CATEGORY;
	if (full && !outranks(value, p.pid, best.at(-1)!)) {
		return;
	}
	const at = best.findIndex((held) => outranks(value, p.pid, held));
	best.splice(at < 0 ? best.length : at, 0, honorOf(p, value));
	best.length = Math.min(best.length, LEADERS_PER_CATEGORY);
};

const fullLeaders = (
	{ category, keys }: Category,
	totals: Totals,
	people: ReadonlyMap<number, Person>,
): CollegeLeader => {
	const best: CollegeHonor[] = [];
	for (const [pid, stats] of totals) {
		const value = valueOf(stats, keys);
		const person = value > 0 ? people.get(pid) : undefined;
		if (person) {
			place(best, person, value);
		}
	}
	return { category, players: best };
};

// The leaders of each category from the totals of the players who played, which is the same list as sorting every player of the world when the order is by value and then by pid. A player with no total has no value, so he is never a leader.
export const leadersOf = (
	totals: Totals,
	people: ReadonlyMap<number, Person>,
): CollegeLeader[] =>
	CATEGORIES.map((category) => fullLeaders(category, totals, people));

const fell = (held: CollegeHonor[], keys: string[], totals: Totals) =>
	held.some(
		(honor) => valueOf(totals.get(honor.pid) ?? {}, keys) < honor.value,
	);

const leadersAmong = (
	{ category, keys }: Category,
	pids: Set<number>,
	totals: Totals,
	people: ReadonlyMap<number, Person>,
): CollegeLeader => {
	const best: CollegeHonor[] = [];
	for (const pid of pids) {
		const value = valueOf(totals.get(pid) ?? {}, keys);
		const person = value > 0 ? people.get(pid) : undefined;
		if (person) {
			place(best, person, value);
		}
	}
	return { category, players: best };
};

// The leaders after one more week, from the leaders before it and the players the week gave a stat to. Totals only grow, so a player the week did not touch cannot pass one who held a place and did not fall, and the week's players and the old leaders are all that can hold a place now. A category where a leader fell, as rushing yards can, is worked out over everyone.
export const leadersAfter = (
	before: CollegeLeader[],
	record: CollegeWeek,
	totals: Totals,
	people: ReadonlyMap<number, Person>,
): CollegeLeader[] => {
	const touched = pidsWithStats(
		record,
		CATEGORIES.map(({ keys }) => keys),
	);
	return CATEGORIES.map((category, i) => {
		const held = before.find((leader) => leader.category === category.category);
		if (!held || fell(held.players, category.keys, totals)) {
			return fullLeaders(category, totals, people);
		}
		const pids = new Set([...held.players.map((h) => h.pid), ...touched[i]!]);
		return leadersAmong(category, pids, totals, people);
	});
};
