import type {
	DraftLotteryResult,
	DraftLotteryResultArray,
} from "../../../common/types/draft.ts";
import type { DraftType } from "../../../common/types/gameAttributes.ts";

// This just came from testing on my machine to see where it gets slower than 1 second to generate the probabilities
const draftLotteryProbsTooSlow = (
	numEquivalenceClasses: number,
	numToPick: number,
) => {
	if (numEquivalenceClasses <= 11) {
		return false;
	} else if (numToPick === 1) {
		return false;
	} else if (numToPick === 2) {
		return numEquivalenceClasses > 150;
	} else if (numToPick === 3) {
		return numEquivalenceClasses > 80;
	} else if (numToPick === 4) {
		return numEquivalenceClasses > 45;
	} else if (numToPick === 5) {
		return numEquivalenceClasses > 30;
	}

	return numEquivalenceClasses * Math.sqrt(numToPick) > 55;
};

type LotteryTeam = { chances: number; index: number };

const sumUnriggedChances = (
	teams: LotteryTeam[],
	riggedLotteryIndexes: Set<number | undefined> | undefined,
) => {
	let sum = 0;
	for (const t of teams) {
		if (!riggedLotteryIndexes?.has(t.index)) {
			sum += t.chances;
		}
	}
	return sum;
};

const findRiggedWinner = (
	teams: LotteryTeam[],
	riggedLotteryIndexesByPick: (number | undefined)[] | undefined,
	pickNumber: number,
) => {
	if (!riggedLotteryIndexesByPick) {
		return undefined;
	}
	const riggedIndex = riggedLotteryIndexesByPick[pickNumber];
	if (riggedIndex === undefined) {
		return undefined;
	}
	return teams.find((t2) => t2.index === riggedIndex);
};

const drawLotteryWinner = (
	teams: LotteryTeam[],
	riggedLotteryIndexes: Set<number | undefined> | undefined,
) => {
	const sum = sumUnriggedChances(teams, riggedLotteryIndexes);

	const rand = Math.random() * sum;
	let sum2 = 0;
	for (const t of teams) {
		if (!riggedLotteryIndexes?.has(t.index)) {
			sum2 += t.chances;
		}
		if (rand < sum2) {
			return t;
		}
	}
	return undefined;
};

// Each entry in this array corresponds to a lottery pick (length is numToPick), each value is either undefined (this pick is not rigged) or has a number (index of chances array)
type RiggedByPick = (number | undefined)[] | undefined;

const toRiggedSet = (riggedByPick: RiggedByPick) =>
	riggedByPick
		? new Set(riggedByPick.filter((index) => index !== undefined))
		: undefined;

export const simLottery = (
	chances: number[],
	numToPick: number,
	riggedLotteryIndexesByPick: RiggedByPick,
): number[] => {
	let teams = chances.map((chance, index) => ({ chances: chance, index }));
	const pickIndexes: number[] = [];
	const riggedLotteryIndexes = toRiggedSet(riggedLotteryIndexesByPick);

	for (let i = 0; i < numToPick; i++) {
		// Short circuit if this is rigged
		const winner =
			findRiggedWinner(teams, riggedLotteryIndexesByPick, pickIndexes.length) ??
			drawLotteryWinner(teams, riggedLotteryIndexes);

		if (winner) {
			pickIndexes.push(winner.index);
			teams = teams.filter((t2) => t2 !== winner);
		}
	}
	return [...pickIndexes, ...teams.map((t) => t.index)];
};

const MONTE_CARLO_ITERATIONS = 100000;

const tallyPickOrder = (probs: number[][], pickOrder: number[]) => {
	for (const [j, k] of pickOrder.entries()) {
		probs[k] ??= [];
		probs[k][j] = (probs[k][j] ?? 0) + 1 / MONTE_CARLO_ITERATIONS;
	}
};

const fillFirstPickProbs = (probs: number[][], chances: number[]) => {
	// First column we can trivially calculate
	const chancesSum = Math.sumPrecise(chances);
	for (const [i, c] of chances.entries()) {
		if (c > 0) {
			probs[i]![0] = c / chancesSum;
		}
	}
};

// If it's too slow to calculate the precise probability, just estimate
const monteCarloLotteryProbs = (
	result: DraftLotteryResultArray,
	numToPick: number,
) => {
	const probs: number[][] = [];
	const chances = result.map((row) => row.chances);

	for (let i = 0; i < MONTE_CARLO_ITERATIONS; i++) {
		tallyPickOrder(probs, simLottery(chances, numToPick, undefined));
	}

	fillFirstPickProbs(probs, chances);
	return probs;
};

// Calculating the binomial coefficient might be slower than log-gamma transformations?
const nChooseK = (n: number, k: number) => {
	// The number of ways you can pick k items is the same as how many ways you can leave n - k items behind
	if (k > n / 2) {
		k = n - k;
	}

	if (k < 0 || k > n) {
		return 0;
	}
	if (k === 0 || n === k) {
		return 1;
	}

	let res = 1;
	for (let i = 1; i <= k; i++) {
		res *= (n - k + i) / i;
	}
	return res;
};

/**
 * Returns probability of drawing 'k' successes from a sample 'N',
 * where the population 'K' contains 'n' total successes.
 * Much faster than enumerating over every state to determine who jumped up because it's combinatorial
 */
const hypergeometricPMF = (
	k: number, // Successes within sample
	N: number, // Total size
	K: number, // Total successes
	n: number, // Sample size
) => {
	const numerator = nChooseK(K, k) * nChooseK(N - K, n - k);
	const denominator = nChooseK(N, n);
	return denominator === 0 ? 0 : numerator / denominator;
};

type EquivalenceClass = {
	chances: number;
	teamIndices: number[];
};

type ProbsMatrix = (number | undefined)[][];

type NoLotteryDraftType = DraftType | "dummy" | undefined;

const hasNoLotteryProbs = (
	draftType: NoLotteryDraftType,
): draftType is
	| undefined
	| "random"
	| "noLottery"
	| "noLotteryReverse"
	| "freeAgents"
	| "dummy" =>
	draftType === undefined ||
	draftType === "random" ||
	draftType === "noLottery" ||
	draftType === "noLotteryReverse" ||
	draftType === "freeAgents" ||
	draftType === "dummy";

const getRandomLotteryProbs = (numTeams: number) => {
	const probs: number[][] = [];
	for (let i = 0; i < numTeams; i++) {
		probs[i] = new Array(numTeams).fill(1 / numTeams);
	}
	return probs;
};

const getCoinFlipProbs = (numTeams: number) => {
	const probs: number[][] = [];
	for (let i = 0; i < numTeams; i++) {
		const row = [];
		for (let j = 0; j < numTeams; j++) {
			if (i === 0 && j <= 1) {
				row[j] = 0.5;
			} else if (i === 1 && j <= 1) {
				row[j] = 0.5;
			} else if (i === j) {
				row[j] = 1;
			} else {
				row[j] = 0;
			}
		}
		probs[i] = row;
	}
	return probs;
};

// This is needed for when teams are not sorted by chances
const startsNewClass = (
	draftType: DraftType,
	key: number,
	lastKey: number | null,
) => (draftType === "cola" || draftType === "custom") && key !== lastKey;

const addToEquivalenceClass = (
	equivalenceMap: Map<number, EquivalenceClass>,
	mapKey: number,
	chances: number,
	teamIndex: number,
) => {
	const existingEquivalence = equivalenceMap.get(mapKey);
	if (existingEquivalence) {
		existingEquivalence.teamIndices.push(teamIndex);
	} else {
		equivalenceMap.set(mapKey, { chances, teamIndices: [teamIndex] });
	}
};

const getEquivalenceClasses = (
	result: DraftLotteryResultArray,
	draftType: DraftType,
) => {
	const equivalenceMap = new Map<number, EquivalenceClass>();
	let lastKey = null;
	let equivalenceClassIdx = 0;

	for (const [i, { chances }] of result.entries()) {
		const key = chances << 3;
		if (startsNewClass(draftType, key, lastKey)) {
			equivalenceClassIdx++;
		}
		lastKey = key;
		addToEquivalenceClass(
			equivalenceMap,
			key + equivalenceClassIdx,
			chances,
			i,
		);
	}
	return Array.from(equivalenceMap.values());
};

type ExactProbsContext = {
	numTeams: number;
	numTeamsBigInt: bigint;
	lowerHalfMask: bigint;
	numToPick: number;
	equivalenceClasses: EquivalenceClass[];
	probs: ProbsMatrix;
	classProbs: number[][];
	pickLayers: (Map<bigint, number> | null)[];
};

const hasBit = (mask: bigint, index: number) => mask & (1n << BigInt(index));

const countSkippedPerClass = (
	equivalenceClasses: EquivalenceClass[],
	drawnTeamsMask: bigint,
) => {
	const skipped: number[] = new Array(equivalenceClasses.length).fill(0);

	for (const [i, equivalenceClass] of equivalenceClasses.entries()) {
		for (const teamIdx of equivalenceClass.teamIndices) {
			if (hasBit(drawnTeamsMask, teamIdx)) {
				skipped[i]!++;
			}
		}
	}
	return skipped;
};

type SkipPlacement = {
	skipSize: number;
	skippedPicksByPriorClasses: number;
	prob: number;
};

type SkipBranch = SkipPlacement & { classSize: number; probNotPicked: number };

const addTeamSkipProbs = (
	ctx: ExactProbsContext,
	teamIdx: number,
	better: number,
	branch: SkipBranch,
) => {
	const { classSize, skipSize } = branch;
	const row = ctx.probs[teamIdx]!;

	for (let jumps = 0; jumps <= Math.min(skipSize, better); jumps++) {
		const probJumped = hypergeometricPMF(
			jumps,
			classSize - 1,
			better,
			skipSize,
		);
		const branchProb = branch.prob * branch.probNotPicked * probJumped;
		const betterRankedTeamsLeft = better - jumps;
		const idx =
			ctx.numToPick + branch.skippedPicksByPriorClasses + betterRankedTeamsLeft;

		row[idx] = (row[idx] ?? 0) + branchProb;
	}
};

// Given that a team didn't jump up into the lottery (the numToPick picks), calculate the probability that X teams ahead in the standings did jump. For example, to find the probability of the team with the 5th best odds getting the 7th pick, calculate the probability of 2 worse teams than them jumping. That is multiplied by the probability of this team not getting picked
const addSkippedClassTeamProbs = (
	ctx: ExactProbsContext,
	equivalenceClass: EquivalenceClass,
	placement: SkipPlacement,
) => {
	const classSize = equivalenceClass.teamIndices.length;
	const probNotPicked = (classSize - placement.skipSize) / classSize;

	if (probNotPicked <= 0) {
		return;
	}

	const branch = { ...placement, classSize, probNotPicked };
	for (const [t, teamIdx] of equivalenceClass.teamIndices.entries()) {
		addTeamSkipProbs(ctx, teamIdx, t, branch);
	}
};

// For the later picks, account for how many times each team was "skipped" (lower lottery team won lottery and moved ahead) and keep track of those probabilities
const placeUndrawnTeams = (
	ctx: ExactProbsContext,
	drawnTeamsMask: bigint,
	prob: number,
) => {
	const skipped = countSkippedPerClass(ctx.equivalenceClasses, drawnTeamsMask);

	// Place all remaining undrawn teams into the remaining slots in strict standings order
	let skippedPicksByPriorClasses = 0;
	for (const [i, equivalenceClass] of ctx.equivalenceClasses.entries()) {
		const skipSize = skipped[i]!;
		const placement = { skipSize, skippedPicksByPriorClasses, prob };

		addSkippedClassTeamProbs(ctx, equivalenceClass, placement);
		skippedPicksByPriorClasses +=
			equivalenceClass.teamIndices.length - skipSize;
	}
};

// Compute probability for each individual equivalence class
const getActiveTeamsPerClass = (
	equivalenceClasses: EquivalenceClass[],
	drawnTeamsMask: bigint,
) => {
	let totalAvailableChances = 0;
	const activeTeamsPerClass: number[][] = [];

	for (const equivalenceClass of equivalenceClasses) {
		const activeTeams: number[] = [];
		for (const i of equivalenceClass.teamIndices) {
			if (!hasBit(drawnTeamsMask, i)) {
				activeTeams.push(i);
			}
		}
		activeTeamsPerClass.push(activeTeams);
		totalAvailableChances += activeTeams.length * equivalenceClass.chances;
	}
	return { activeTeamsPerClass, totalAvailableChances };
};

type LayerState = {
	currentLayer: number;
	prob: number;
	drawnTeamsMask: bigint;
	filledSlotsMask: bigint;
	currentPick: number;
};

const findOpenSlot = (filledSlotsMask: bigint, startPick: number) => {
	let pick = startPick;
	while (hasBit(filledSlotsMask, pick)) {
		pick++;
	}
	return pick;
};

type ClassBranch = {
	classIndex: number;
	activeTeams: number[];
	totalAvailableChances: number;
};

const addToNextLayer = (
	ctx: ExactProbsContext,
	layer: number,
	key: bigint,
	amount: number,
) => {
	const pickLayer = ctx.pickLayers[layer]!;
	pickLayer.set(key, (pickLayer.get(key) ?? 0) + amount);
};

// The probability is the chances a class has multiplied by the teams in the class divided by total chances of all undrawn teams. The probability is multiplied by the amount of teams in the class when added to the next layer
const branchOnClass = (
	ctx: ExactProbsContext,
	state: LayerState,
	{ classIndex, activeTeams, totalAvailableChances }: ClassBranch,
) => {
	const { currentLayer, prob, drawnTeamsMask, filledSlotsMask } = state;
	const { chances } = ctx.equivalenceClasses[classIndex]!;
	const branchProb = prob * (chances / totalAvailableChances);
	const targetPick = findOpenSlot(filledSlotsMask, state.currentPick);

	if (targetPick < ctx.numTeams) {
		ctx.classProbs[classIndex]![targetPick]! += branchProb * activeTeams.length;
	}

	const nextDrawnMask = drawnTeamsMask | (1n << BigInt(activeTeams[0]!));
	const nextFilledMask = filledSlotsMask | (1n << BigInt(targetPick));
	const nextKey = (nextFilledMask << ctx.numTeamsBigInt) | nextDrawnMask;

	addToNextLayer(
		ctx,
		currentLayer + 1,
		nextKey,
		branchProb * activeTeams.length,
	);
};

const expandDraw = (ctx: ExactProbsContext, state: LayerState) => {
	const { activeTeamsPerClass, totalAvailableChances } = getActiveTeamsPerClass(
		ctx.equivalenceClasses,
		state.drawnTeamsMask,
	);

	if (totalAvailableChances === 0) {
		return;
	}

	// Use the first active team per class
	for (const [classIndex, activeTeams] of activeTeamsPerClass.entries()) {
		if (activeTeams[0] !== undefined) {
			const branch = { classIndex, activeTeams, totalAvailableChances };
			branchOnClass(ctx, state, branch);
		}
	}
};

const findFirstOpenPick = (filledSlotsMask: bigint, numTeams: number) => {
	let currentPick = 0;
	while (currentPick < numTeams && hasBit(filledSlotsMask, currentPick)) {
		currentPick++;
	}
	return currentPick;
};

// Extract masks from the bitmask, the first half for drawn teams, and the second half for filled teams. Since it's a BigInt, the amount of picks shouldn't be restricted
const processLayerState = (
	ctx: ExactProbsContext,
	currentLayer: number,
	stateKey: bigint,
	prob: number,
) => {
	const drawnTeamsMask = stateKey & ctx.lowerHalfMask;
	const filledSlotsMask = stateKey >> ctx.numTeamsBigInt;
	const currentPick = findFirstOpenPick(filledSlotsMask, ctx.numTeams);
	if (currentPick >= ctx.numTeams) {
		return;
	}
	if (currentLayer === ctx.numToPick) {
		placeUndrawnTeams(ctx, drawnTeamsMask, prob);
		return;
	}
	const state = { currentLayer, prob, drawnTeamsMask, filledSlotsMask };
	expandDraw(ctx, { ...state, currentPick });
};

// Divide the probabilities among each class equally
const divideClassProbs = (ctx: ExactProbsContext) => {
	for (const [equivalenceClass, classProb] of Iterator.zip(
		[ctx.equivalenceClasses, ctx.classProbs],
		{
			mode: "strict",
		},
	)) {
		const classSize = equivalenceClass.teamIndices.length;
		for (let slot = 0; slot < ctx.numToPick; slot++) {
			const totalSlotProb = classProb[slot]!;
			if (totalSlotProb > 0) {
				const probPerTeam = totalSlotProb / classSize;
				for (const teamIdx of equivalenceClass.teamIndices) {
					ctx.probs[teamIdx]![slot] = probPerTeam;
				}
			}
		}
	}
};

// I severely doubt precomputing numTeamsBigInt changes anything, but it's more readable. The probs and class probs are values that we'll definitely fill in soon
const createExactProbsContext = (
	numTeams: number,
	numToPick: number,
	equivalenceClasses: EquivalenceClass[],
): ExactProbsContext => {
	const numTeamsBigInt = BigInt(numTeams);
	return {
		numTeams,
		numTeamsBigInt,
		lowerHalfMask: (1n << numTeamsBigInt) - 1n,
		numToPick,
		equivalenceClasses,
		probs: Array.from({ length: numTeams }, () =>
			new Array<number | undefined>(numTeams).fill(undefined),
		),
		classProbs: equivalenceClasses.map(() =>
			new Array<number>(numTeams).fill(0),
		),
		pickLayers: Array.from({ length: numTeams + 1 }, () => new Map()),
	};
};

// Find the lowest available pick slot that hasn't been filled yet
const sweepLayers = (ctx: ExactProbsContext) => {
	for (let currentLayer = 0; currentLayer < ctx.numTeams; currentLayer++) {
		for (const [stateKey, prob] of ctx.pickLayers[currentLayer]!) {
			if (prob <= 0) {
				continue;
			}
			processLayerState(ctx, currentLayer, stateKey, prob);
		}
		ctx.pickLayers[currentLayer] = null;
	}
};

const getExactLotteryProbs = (
	numTeams: number,
	numToPick: number,
	equivalenceClasses: EquivalenceClass[],
) => {
	const ctx = createExactProbsContext(numTeams, numToPick, equivalenceClasses);

	// Start at the first pick with 0 teams drawn, 0 slots filled with 100% chance
	ctx.pickLayers[0]!.set(0n, 1.0);

	sweepLayers(ctx);
	divideClassProbs(ctx);

	return ctx.probs;
};

const getSimpleLotteryProbs = (draftType: DraftType, numTeams: number) => {
	if (draftType === "randomLottery") {
		return getRandomLotteryProbs(numTeams);
	}
	if (draftType === "coinFlip") {
		return getCoinFlipProbs(numTeams);
	}
	return undefined;
};

// Clever dynamic programming and bitmask stuff below comes from wiigeneral https://discord.com/channels/@me/1511922269084188723/1514152028039811153
const getComputedLotteryProbs = (
	result: DraftLotteryResultArray,
	draftType: DraftType,
	numToPick: number,
) => {
	const equivalenceClasses = getEquivalenceClasses(result, draftType);
	const tooSlow = draftLotteryProbsTooSlow(
		equivalenceClasses.length,
		numToPick,
	);

	// Estimate probs if it is too slow
	const probs = tooSlow
		? monteCarloLotteryProbs(result, numToPick)
		: getExactLotteryProbs(result.length, numToPick, equivalenceClasses);
	return { tooSlow, probs };
};

export const getDraftLotteryProbs = (
	draftLotteryResult: DraftLotteryResult<boolean> | undefined,
	draftType: DraftType | "dummy" | undefined,
	numToPick: number,
): { tooSlow: boolean; probs?: (number | undefined)[][] } => {
	const result = draftLotteryResult?.result;
	if (result === undefined || hasNoLotteryProbs(draftType)) {
		return { tooSlow: false };
	}

	const simpleProbs = getSimpleLotteryProbs(draftType, result.length);
	if (simpleProbs) {
		return { tooSlow: false, probs: simpleProbs };
	}

	return getComputedLotteryProbs(result, draftType, numToPick);
};
