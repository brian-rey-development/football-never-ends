import { GameSim, type CallAnswer, type Coached } from "@fne/football/sim";
import type { FieldTrack } from "../../../common/fieldTrack.ts";
import type {
	CoverageCall,
	SheetCall,
	SheetPoint,
} from "../../../common/liveCall.ts";
import type { FieldCall } from "./fieldResolver/index.ts";
import { trackedResolver, type FieldEngine } from "./fieldResolver/tracked.ts";

type GameOptions = Omit<
	ConstructorParameters<typeof GameSim>[0],
	"resolver" | "coached"
>;

type Defense = { answer: CallAnswer; field: FieldCall };

const defense = (
	shell: "oneHigh" | "twoHigh",
	coverage?: FieldCall["coverage"],
): Defense => ({
	// With no coverage named, the adapter picks one of the pressures
	answer: { defense: { shell, blitz: coverage === undefined } },
	field: { coverage },
});

const COVERAGES: Record<CoverageCall, Defense> = {
	man: defense("oneHigh", "c1"),
	cover3: defense("oneHigh", "c3"),
	cover2: defense("twoHigh", "c2"),
	quarters: defense("twoHigh", "c4"),
	blitz: defense("oneHigh"),
};

const fromSheet = (
	call: SheetCall,
): { answer?: CallAnswer; field: FieldCall } => {
	if (call.kind === "defense") {
		return COVERAGES[call.coverage];
	}
	if (call.kind === "play") {
		return {
			answer: { playType: call.playType },
			field: { family: call.family },
		};
	}
	return { field: {} };
};

// A call is for one snap, so the next snap of the other side starts clean
const callHolder = () => {
	let asked: FieldCall = {};
	return {
		ask: (call: FieldCall) => {
			asked = call;
		},
		take: () => {
			const call = asked;
			asked = {};
			return call;
		},
	};
};

// Hands over the events and tracks the reader has not had yet
const reader = (sim: GameSim, tracks: readonly FieldTrack[]) => {
	const sent = { events: 0, tracks: 0 };
	return () => {
		const all = sim.playByPlay.getPlayByPlay() ?? [];
		const fresh = {
			events: all.slice(sent.events),
			tracks: tracks.slice(sent.tracks),
		};
		sent.events = all.length;
		sent.tracks = tracks.length;
		return fresh;
	};
};

// The field part of a call waits for the snap, the rest answers the game
const heard = (sheet: SheetCall, held: ReturnType<typeof callHolder>) => {
	const { answer, field } = fromSheet(sheet);
	held.ask(field);
	return answer;
};

const pointOf = (
	step: IteratorResult<SheetPoint, unknown>,
): SheetPoint | undefined => (step.done ? undefined : step.value);

// A game that stops at each of the coach's plays and goes on when told what to call
export const createLiveSession = (
	options: GameOptions,
	engine: FieldEngine,
	coached: Coached,
) => {
	const held = callHolder();
	const field = trackedResolver(options.gid, engine, held.take);
	const sim = new GameSim({ ...options, resolver: field.resolver, coached });
	const game = sim.play();
	let step = game.next();
	const read = reader(sim, field.tracks);
	const take = () => ({ ...read(), point: pointOf(step) });
	const call = (sheet: SheetCall) => {
		if (!step.done) {
			step = game.next(heard(sheet, held));
		}
		return take();
	};
	return { sim, take, call };
};

export type LiveSession = ReturnType<typeof createLiveSession>;
