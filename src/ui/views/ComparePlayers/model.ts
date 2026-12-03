import { getField } from "../../../common/utils.ts";
import { type Range } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { scoutedRating } from "../../../common/scoutedRatings.ts";
import { countText } from "../../../common/countText.ts";
import { getCol } from "../../util/getCols.ts";
import { lowerIsBetter } from "../../../common/lowerIsBetter.ts";
import { rangeLabel } from "@fne/football";
import { PLAYER } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import { groupAwards } from "../../util/groupAwards.ts";
import { helpers } from "../../util/helpers.ts";

export type CompareView = View<"comparePlayers">;
export type Entry = CompareView["players"][number];
type P = Entry["p"];

type Cell = { text: string; value?: number; lo?: number; hi?: number };

export type CompareRow = {
	key: string;
	group: string;
	label: string;
	tip?: string;
	cells: Cell[];
	lowerIsBetter?: boolean;
};

const HIDDEN = "?";

const isCareer = (entries: Entry[]) => entries[0]?.season === "career";

const ratingRange = (p: P, key: string) => scoutedRating(p.ratings, key);

const rangeCell = (range: Range | undefined): Cell =>
	range
		? { text: rangeLabel(range), value: range.est, lo: range.lo, hi: range.hi }
		: { text: HIDDEN };

const RATING_LABEL: Record<string, string> = {
	ovr: copy.terms.ability.label,
	pot: copy.terms.potential.label,
};

const ratingKey = (key: string) =>
	key === "ovr" ? "Ovr" : key === "pot" ? "Pot" : `rating:${key}`;

export const ratingRows = (view: CompareView): CompareRow[] => {
	const group = isCareer(view.players)
		? copy.comparePlayers.groups.peakRatings
		: copy.comparePlayers.groups.ratings;
	return view.ratings.map((key) => {
		const col = getCol(ratingKey(key));
		return {
			key: `rating-${key}`,
			group,
			label: RATING_LABEL[key] ?? col.title,
			tip: col.desc,
			cells: view.players.map(({ p }) => rangeCell(ratingRange(p, key))),
		};
	});
};

export const statRows = (view: CompareView): CompareRow[] =>
	view.stats.map((stat) => {
		const col = getCol(`stat:${stat}`);
		return {
			key: `stat-${stat}`,
			group: copy.terms.stats.label,
			label: col.title,
			tip: col.desc,
			lowerIsBetter: lowerIsBetter.has(stat),
			cells: view.players.map(({ p }) => {
				const raw = getField(p.stats, stat);
				const text = helpers.roundStat(typeof raw === "number" ? raw : 0, stat);
				return { text, value: Number.parseFloat(text) };
			}),
		};
	});

const draftText = (p: P) => {
	if (p.tid === PLAYER.UNDRAFTED) {
		return copy.comparePlayers.draft.prospect;
	}
	return p.draft.round === 0
		? copy.comparePlayers.draft.undrafted
		: fill(copy.comparePlayers.draft.round, {
				round: p.draft.round,
				pick: p.draft.pick,
			});
};

// The worker formats contracts and earnings in millions of dollars
const millions = (amount: number) => helpers.formatCurrency(amount, "M");

const contractText = (entry: Entry, currentSeason: number) => {
	const { p, season } = entry;
	if (p.tid === PLAYER.UNDRAFTED) {
		return "";
	}
	if (season === "career") {
		return p.salariesTotal > 0
			? fill(copy.comparePlayers.contract.earned, {
					amount: millions(p.salariesTotal),
				})
			: "";
	}
	const amount = millions(p.contract.amount);
	const freeAgent = season === currentSeason && p.tid === PLAYER.FREE_AGENT;
	return freeAgent
		? fill(copy.comparePlayers.contract.asking, { amount })
		: fill(copy.comparePlayers.contract.through, {
				amount,
				exp: p.contract.exp,
			});
};

const ageCell = (entry: Entry): Cell => {
	const age = entry.p.ratings.season - entry.p.born.year;
	return { text: String(age), value: age };
};

export const bioRows = (
	view: CompareView,
	currentSeason: number,
): CompareRow[] => {
	const career = isCareer(view.players);
	const rows: CompareRow[] = [
		career
			? {
					key: "exp",
					group: copy.comparePlayers.groups.bio,
					label: copy.players.shared.experience,
					cells: view.players.map(({ p }) => ({
						text: countText(p.experience, copy.players.shared.units.season),
						value: p.experience,
					})),
				}
			: {
					key: "age",
					group: copy.comparePlayers.groups.bio,
					label: copy.terms.age.label,
					lowerIsBetter: true,
					cells: view.players.map(ageCell),
				},
		{
			key: "pos",
			group: copy.comparePlayers.groups.bio,
			label: copy.terms.position.label,
			cells: view.players.map(({ p }) => ({ text: p.ratings.pos })),
		},
		{
			key: "draft",
			group: copy.comparePlayers.groups.bio,
			label: copy.terms.drafted.label,
			cells: view.players.map(({ p }) => ({ text: draftText(p) })),
		},
	];
	const contracts = view.players.map((entry) => ({
		text: contractText(entry, currentSeason),
	}));
	return contracts.some((cell) => cell.text !== "")
		? [
				...rows,
				{
					key: "contract",
					group: copy.comparePlayers.groups.bio,
					label: copy.terms.contract.label,
					cells: contracts,
				},
			]
		: rows;
};

export const awardRows = (view: CompareView): CompareRow[] => {
	const all = groupAwards(
		view.players.flatMap(({ p }) => p.awards),
		true,
	);
	const perPlayer = view.players.map(({ p }) => groupAwards(p.awards, true));
	return all.map((award) => ({
		key: `award-${award.type}`,
		group: copy.comparePlayers.groups.awards,
		label: award.type,
		tip: award.long,
		cells: perPlayer.map((awards) => {
			const count = awards.find((a) => a.type === award.type)?.count ?? 0;
			return { text: count > 0 ? String(count) : "", value: count };
		}),
	}));
};

// Scouted ranges only crown a leader whose whole range clears every other one, since overlapping ranges could go either way
const clearsOthers = (cells: Cell[], i: number, lower: boolean) =>
	cells.every((other, j) => {
		const self = cells[i]!;
		if (j === i || self.lo === undefined || other.lo === undefined) {
			return true;
		}
		return lower ? self.hi! < other.lo : self.lo > other.hi!;
	});

// The leader of a row is marked only when the players actually differ on it
export const bestIndexes = (row: CompareRow): Set<number> => {
	const values = row.cells.map((cell) => cell.value);
	const known = values.filter((v): v is number => v !== undefined);
	if (known.length < 2 || new Set(known).size === 1) {
		return new Set();
	}
	const lower = !!row.lowerIsBetter;
	const best = lower ? Math.min(...known) : Math.max(...known);
	return new Set(
		values.flatMap((v, i) =>
			v === best && clearsOthers(row.cells, i, lower) ? [i] : [],
		),
	);
};

export const entryLabel = (entry: Entry) =>
	entry.season === "career" ? copy.terms.career.label : String(entry.season);
