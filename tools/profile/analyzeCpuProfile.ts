import { readFileSync } from "node:fs";

type CallFrame = { functionName: string; url: string; lineNumber: number };
type ProfileNode = { id: number; callFrame: CallFrame; children?: number[] };
type CpuProfile = {
	nodes: ProfileNode[];
	samples: number[];
	timeDeltas: number[];
	startTime: number;
	endTime: number;
};

const DEFAULT_TOP = 30;
const MICROSECONDS_PER_MS = 1000;
const NODE_MODULES = "/node_modules/";

// Labels dependency frames with their package, since many packages share file names like index.js
const frameKey = ({ callFrame }: ProfileNode) => {
	const { url } = callFrame;
	const file = url.split("/").pop() || "(native)";
	const name = callFrame.functionName || "(anon)";
	const packagePath = url.split(NODE_MODULES).pop();
	if (url.includes(NODE_MODULES) && packagePath) {
		const scoped = packagePath.startsWith("@");
		const pkg = packagePath
			.split("/")
			.slice(0, scoped ? 2 : 1)
			.join("/");
		return `${name} [${pkg}] ${file}`;
	}
	return `${name} ${file}`;
};

const getParents = (profile: CpuProfile) => {
	const parents = new Map<number, number>();
	for (const node of profile.nodes) {
		for (const child of node.children ?? []) {
			parents.set(child, node.id);
		}
	}
	return parents;
};

const add = (map: Map<string, number>, key: string, ms: number) => {
	map.set(key, (map.get(key) ?? 0) + ms);
};

// Self time is when the function was on top of the stack, inclusive time is when it was anywhere in the stack. Each sample is weighted by the time V8 recorded until the next one.
const aggregate = (profile: CpuProfile) => {
	const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
	const parents = getParents(profile);
	const self = new Map<string, number>();
	const inclusive = new Map<string, number>();
	for (const [i, sampleId] of profile.samples.entries()) {
		const ms = (profile.timeDeltas[i + 1] ?? 0) / MICROSECONDS_PER_MS;
		add(self, frameKey(nodes.get(sampleId)!), ms);
		const seen = new Set<string>();
		for (let id: number | undefined = sampleId; id !== undefined;) {
			const key = frameKey(nodes.get(id)!);
			if (!seen.has(key)) {
				seen.add(key);
				add(inclusive, key, ms);
			}
			id = parents.get(id);
		}
	}
	return { self, inclusive };
};

const formatTop = (
	msByKey: Map<string, number>,
	totalMs: number,
	top: number,
) =>
	[...msByKey.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, top)
		.map(([key, ms]) => {
			const pct = ((100 * ms) / totalMs).toFixed(1).padStart(5);
			return `${ms.toFixed(0).padStart(7)}ms ${pct}%  ${key}`;
		})
		.join("\n");

const [file, topArg] = process.argv.slice(2);
if (!file) {
	throw new Error(
		"Usage: node tools/profile/analyzeCpuProfile.ts PROFILE [TOP]",
	);
}
const top = topArg ? Number(topArg) : DEFAULT_TOP;
const profile = JSON.parse(readFileSync(file, "utf8")) as CpuProfile;
const totalMs = (profile.endTime - profile.startTime) / MICROSECONDS_PER_MS;
const { self, inclusive } = aggregate(profile);

console.log(`total ${totalMs.toFixed(0)}ms, ${profile.samples.length} samples`);
console.log(`\n=== SELF ===\n${formatTop(self, totalMs, top)}`);
console.log(`\n=== INCLUSIVE ===\n${formatTop(inclusive, totalMs, top)}`);
