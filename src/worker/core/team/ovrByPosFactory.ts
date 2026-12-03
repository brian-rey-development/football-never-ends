import { positionCount } from "@fne/football";

type Player = {
	value?: number;
	ratings: {
		ovr: number;
		ovrs?: Record<string, number> | undefined;
		pos: string;
	};
};

type WholeRosterPlayer = Player & { value: number };
type PlayerInfo = { pos: string; value: number };
type Group = { pos: string; values: number[]; terms: number[] };

const getPlayerInfo = (players: Player[], wholeRoster: boolean | undefined) =>
	players.map((p) => {
		const { pos } = p.ratings;
		if (!wholeRoster) {
			return { pos, value: p.ratings.ovrs?.[pos] ?? p.ratings.ovr };
		}
		if (p.value === undefined) {
			throw new Error("wholeRoster needs the value of every player");
		}
		return { pos, value: p.value };
	});

const groupValues = (playerInfo: PlayerInfo[], onlyPos?: string) => {
	const valuesByPos: Record<string, number[]> = {};
	for (const { pos, value } of playerInfo) {
		if (onlyPos !== undefined && onlyPos !== pos) {
			continue;
		}
		if (!valuesByPos[pos]) {
			valuesByPos[pos] = [];
		}
		valuesByPos[pos].push(value);
	}
	return Object.entries(valuesByPos);
};

const addTerms = (predictedMOV: number, terms: number[]) => {
	for (const term of terms) {
		predictedMOV += term;
	}
	return predictedMOV;
};

type RosterModel = {
	weightsByPos: Record<string, number[]>;
	intercept: number;
	scale: (predictedMOV: number) => number;
};

const getWeight = (
	weightsByPos: Record<string, number[]>,
	pos: string,
	i: number,
) => {
	const weights = weightsByPos[pos]!;
	let weight = weights[i];
	if (weight === undefined) {
		const minLength = weights.length;
		// Decay slower at positions with more injury substitutions.
		const base = (3 + minLength) * 0.05;
		const lastWeight = weights.at(-1)!;
		let exponent = i - minLength + 1;
		if (i >= positionCount(pos)!) {
			exponent += 2;
		}
		weight = lastWeight * base ** exponent;
	}
	return weight;
};

const getTerms = (
	weightsByPos: Record<string, number[]>,
	pos: string,
	values: number[],
	wholeRoster: boolean | undefined,
	coefficients?: number[],
) => {
	const minLength = weightsByPos[pos]!.length;
	const count = wholeRoster ? Math.max(values.length, minLength) : minLength;
	const terms = [];
	for (let i = 0; i < count; i++) {
		// Prepared batches reuse coefficients, including extrapolated bench
		// weights. Both evaluators use the same coefficient and padding rules.
		const weight = coefficients
			? (coefficients[i] ??= getWeight(weightsByPos, pos, i))
			: getWeight(weightsByPos, pos, i);
		terms.push(weight * (values[i] ?? 0));
	}
	return terms;
};

const evaluateOvr = (
	{ weightsByPos, intercept, scale }: RosterModel,
	players: Player[],
	{ onlyPos, wholeRoster }: { onlyPos?: string; wholeRoster?: boolean },
) => {
	const playerInfo = getPlayerInfo(players, wholeRoster);
	playerInfo.sort((a, b) => b.value - a.value);

	let predictedMOV = intercept;
	for (const [pos, values] of groupValues(playerInfo, onlyPos)) {
		predictedMOV = addTerms(
			predictedMOV,
			getTerms(weightsByPos, pos, values, wholeRoster),
		);
	}
	return onlyPos || wholeRoster ? predictedMOV : scale(predictedMOV);
};

const insertSortedValue = (values: number[], value: number) => {
	let valueIndex = 0;
	while (valueIndex < values.length && values[valueIndex]! >= value) {
		valueIndex += 1;
	}
	values.splice(valueIndex, 0, value);
	return valueIndex;
};

// A new best player can also move their position group earlier in
// the sum. Keep every individual addition in the ordinary order.
const findGroupIndex = (
	groups: Group[],
	group: Group | undefined,
	valueIndex: number,
	value: number,
) => {
	if (group !== undefined && valueIndex > 0) {
		return groups.indexOf(group);
	}

	let groupIndex = 0;
	while (
		groupIndex < groups.length &&
		groups[groupIndex]!.values[0]! >= value
	) {
		groupIndex += 1;
	}
	return groupIndex;
};

const sumWithReplacedGroup = (
	intercept: number,
	groups: Group[],
	replaced: Group | undefined,
	groupIndex: number,
	terms: number[],
) => {
	let predictedMOV = intercept;
	for (let i = 0; i <= groups.length; i++) {
		if (i === groupIndex) {
			predictedMOV = addTerms(predictedMOV, terms);
		}
		const otherGroup = groups[i];
		if (otherGroup !== undefined && otherGroup !== replaced) {
			predictedMOV = addTerms(predictedMOV, otherGroup.terms);
		}
	}
	return predictedMOV;
};

type TermsGetter = (pos: string, values: number[]) => number[];

const makeTermsGetter = (
	weightsByPos: Record<string, number[]>,
): TermsGetter => {
	const coefficientsByPos: Record<string, number[]> = {};
	return (pos, values) =>
		getTerms(weightsByPos, pos, values, true, (coefficientsByPos[pos] ??= []));
};

const buildGroups = (
	players: WholeRosterPlayer[],
	getWholeRosterTerms: TermsGetter,
): Group[] => {
	const playerInfo = getPlayerInfo(players, true);
	playerInfo.sort((a, b) => b.value - a.value);
	return groupValues(playerInfo).map(([pos, values]) => ({
		pos,
		values,
		terms: getWholeRosterTerms(pos, values),
	}));
};

const sumGroupTerms = (intercept: number, groups: Group[]) => {
	let total = intercept;
	for (const group of groups) {
		total = addTerms(total, group.terms);
	}
	return total;
};

// A preparation belongs to one roster at a point in time. Then you can more efficiently evaluate how adding one player to the team changes ovr, for a set of candidate players (such as draft prospects or free agents). Overall this is just like 2% faster for simming an entire season, so not a huge improvement given the complexity, but maybe worth it.
const prepareWholeRoster = (
	{ weightsByPos, intercept }: RosterModel,
	players: WholeRosterPlayer[],
) => {
	const getWholeRosterTerms = makeTermsGetter(weightsByPos);
	const groups = buildGroups(players, getWholeRosterTerms);
	const groupsByPos = new Map(groups.map((group) => [group.pos, group]));
	const baseline = sumGroupTerms(intercept, groups);
	const withPlayer = (p: WholeRosterPlayer) => {
		const group = groupsByPos.get(p.ratings.pos);
		const values = group?.values.slice() ?? [];
		const valueIndex = insertSortedValue(values, p.value);
		const terms = getWholeRosterTerms(p.ratings.pos, values);
		const groupIndex = findGroupIndex(groups, group, valueIndex, p.value);
		return sumWithReplacedGroup(intercept, groups, group, groupIndex, terms);
	};

	return { baseline, withPlayer };
};

const ovrByPosFactory = (
	weightsByPos: Record<string, number[]>,
	intercept: number,
	scale: (predictedMOV: number) => number,
) => {
	const model: RosterModel = { weightsByPos, intercept, scale };

	const ovr = (
		players: Player[],
		options: { onlyPos?: string; wholeRoster?: boolean },
	) => evaluateOvr(model, players, options);

	return {
		ovr,
		prepareWholeRoster: (players: WholeRosterPlayer[]) =>
			prepareWholeRoster(model, players),
	};
};

export default ovrByPosFactory;
