// Where the CPU time of a league goes, from a V8 .cpuprofile. Self time is grouped by what the file is for, so the share of the game loop, the scouting perception and the IndexedDB stand-in can be read off without a profiler UI.

export type CpuProfile = {
	nodes: { id: number; callFrame: { functionName: string; url: string } }[];
	samples: number[];
	timeDeltas: number[];
};

type Category = { name: string; pattern: RegExp };

export const CATEGORIES: readonly Category[] = [
	{ name: "game loop (GameSim, core/game)", pattern: /GameSim\.|core\/game\// },
	{
		name: "scouting and team perception",
		pattern:
			/player\/(scouting|teamPerception|estimateCache|aiScouting|aiKnowledge)/,
	},
	{ name: "fake-indexeddb", pattern: /fake-indexeddb/ },
	{ name: "worker/db cache layer", pattern: /worker\/db\// },
	{ name: "player format and getCopies", pattern: /player\/format|getCopies/ },
	{ name: "draft", pattern: /core\/draft\// },
	{
		name: "trade and value",
		pattern: /ValueChangeCalculator|core\/trade/,
	},
	{ name: "free agents", pattern: /core\/freeAgents/ },
	{
		name: "player development, ovr and value",
		pattern: /player\/(develop|ovr|value|genRatings|compositeRating)|ovr\./,
	},
	{ name: "executive code", pattern: /core\/executive/ },
	{
		name: "cloning (structuredClone, just-clone, helpers)",
		pattern: /just-clone|js_transferable|helpers\.ts/,
	},
];

const NATIVE = "node and V8 internals";
const OTHER = "other engine code";

const categoryOf = (url: string, functionName: string) => {
	if (url === "") {
		return functionName === "(garbage collector)"
			? "garbage collector"
			: NATIVE;
	}
	return (
		CATEGORIES.find((category) => category.pattern.test(url))?.name ?? OTHER
	);
};

export const selfTimeByCategory = (profile: CpuProfile) => {
	const frames = new Map(
		profile.nodes.map((node) => [node.id, node.callFrame]),
	);
	const totals = new Map<string, number>();
	profile.samples.forEach((id, i) => {
		const frame = frames.get(id);
		const name = frame ? categoryOf(frame.url, frame.functionName) : NATIVE;
		totals.set(name, (totals.get(name) ?? 0) + (profile.timeDeltas[i] ?? 0));
	});
	const all = [...totals.values()].reduce((sum, time) => sum + time, 0);
	return [...totals]
		.map(([name, time]) => ({ name, ms: time / 1000, share: time / all }))
		.sort((a, b) => b.ms - a.ms);
};

export const formatSummary = (profile: CpuProfile) =>
	selfTimeByCategory(profile)
		.map(
			({ name, ms, share }) =>
				`${(share * 100).toFixed(1).padStart(5)}%  ${ms.toFixed(0).padStart(7)} ms  ${name}`,
		)
		.join("\n");
