// Archetypes read only the scouts' estimates against the position's average starter, so they describe what the front office believes, not the engine's truth

type Weights = Partial<Record<string, number>>;
type Profile = { name: string; weights: Weights };

const ARCHETYPES: Record<string, Profile[]> = {
	QB: [
		{ name: "Pocket passer", weights: { tha: 2, thv: 2, thp: 1, spd: -1 } },
		{ name: "Mobile quarterback", weights: { spd: 2, elu: 2, thp: 1 } },
		{ name: "Gunslinger", weights: { thp: 3, thv: 1, tha: -1 } },
		{ name: "Game manager", weights: { thv: 2, tha: 2, bsc: 1, thp: -1 } },
	],
	RB: [
		{ name: "Power back", weights: { stre: 2, bsc: 2, elu: -1 } },
		{ name: "Elusive back", weights: { elu: 2, spd: 2 } },
		{ name: "Receiving back", weights: { rtr: 2, hnd: 2 } },
		{ name: "Workhorse back", weights: { endu: 2, bsc: 1, stre: 1 } },
	],
	WR: [
		{ name: "Deep threat", weights: { spd: 3, hgt: 1 } },
		{ name: "Possession receiver", weights: { hnd: 2, rtr: 2, spd: -1 } },
		{ name: "Slot receiver", weights: { elu: 2, rtr: 2 } },
		{ name: "Big target", weights: { hgt: 2, stre: 1, hnd: 1 } },
	],
	TE: [
		{ name: "Receiving tight end", weights: { rtr: 2, hnd: 2, spd: 1 } },
		{ name: "Blocking tight end", weights: { rbk: 2, pbk: 2, stre: 1 } },
		{
			name: "Balanced tight end",
			weights: { rtr: 1, hnd: 1, rbk: 1, pbk: 1 },
		},
	],
	OL: [
		{ name: "Pass protector", weights: { pbk: 3 } },
		{ name: "Road grader", weights: { rbk: 2, stre: 2 } },
		{ name: "Athletic lineman", weights: { spd: 2, rbk: 1, pbk: 1 } },
	],
	DL: [
		{ name: "Pass rusher", weights: { prs: 3, spd: 1 } },
		{ name: "Run stuffer", weights: { rns: 2, stre: 2 } },
		{ name: "Balanced lineman", weights: { prs: 1, rns: 1, tck: 1 } },
	],
	LB: [
		{ name: "Coverage linebacker", weights: { pcv: 2, spd: 2 } },
		{ name: "Run stopper", weights: { rns: 2, tck: 2 } },
		{ name: "Edge rusher", weights: { prs: 3, spd: 1 } },
	],
	CB: [
		{ name: "Cover corner", weights: { pcv: 3, spd: 1 } },
		{ name: "Physical corner", weights: { tck: 2, stre: 1, hgt: 1, pcv: 1 } },
		{ name: "Speed corner", weights: { spd: 3, pcv: 1 } },
	],
	S: [
		{ name: "Center fielder", weights: { pcv: 2, spd: 2 } },
		{ name: "Box safety", weights: { tck: 2, rns: 2, stre: 1 } },
		{ name: "Hybrid safety", weights: { pcv: 1, tck: 1, spd: 1 } },
	],
	K: [
		{ name: "Big leg kicker", weights: { kpw: 2, kac: -1 } },
		{ name: "Accurate kicker", weights: { kac: 2, kpw: -1 } },
		{ name: "Complete kicker", weights: { kpw: 1, kac: 1 } },
	],
	P: [
		{ name: "Big leg punter", weights: { ppw: 2, pac: -1 } },
		{ name: "Directional punter", weights: { pac: 2, ppw: -1 } },
		{ name: "Complete punter", weights: { ppw: 1, pac: 1 } },
	],
};

export type RatingView = { est: number; ref: number | undefined };

// Weighted average gap to the average starter, in rating points
const scoreOf = (weights: Weights, ratings: Record<string, RatingView>) => {
	let total = 0;
	let weightSum = 0;
	for (const [key, weight = 0] of Object.entries(weights)) {
		const rating = ratings[key];
		if (rating) {
			total += weight * (rating.est - (rating.ref ?? rating.est));
			weightSum += Math.abs(weight);
		}
	}
	return weightSum > 0 ? total / weightSum : 0;
};

export const archetypeOf = (pos: string, ratings: Record<string, RatingView>) =>
	(ARCHETYPES[pos] ?? [])
		.map((profile) => ({
			name: profile.name,
			score: scoreOf(profile.weights, ratings),
		}))
		.toSorted((a, b) => b.score - a.score)[0]?.name;
