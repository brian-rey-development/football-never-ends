import { ALL_DCALLS } from "@fne/field";
import { GameSim, type CallAnswer, type Coached } from "@fne/football/sim";
import type { FieldTrack } from "../../../common/fieldTrack.ts";
import type { SheetCall, SheetPoint } from "../../../common/liveCall.ts";
import { trackedResolver, type FieldEngine } from "./fieldResolver/tracked.ts";
import { defenseCards, offenseCards } from "./playCards/index.ts";

type GameOptions = Omit<
	ConstructorParameters<typeof GameSim>[0],
	"resolver" | "coached"
>;

// The game plans for the shell and the pressure, the field plays the coverage itself
const defending = (coverage: string): CallAnswer => {
	const call = ALL_DCALLS.find((c) => c.id === coverage);
	if (!call) {
		throw new Error(`${coverage} is not a defensive call`);
	}
	return {
		defense: {
			shell: call.shell === 2 ? "twoHigh" : "oneHigh",
			blitz: call.blitz.length > 0,
		},
		snap: { coverage },
	};
};

const answerOf = (call: SheetCall): CallAnswer | undefined => {
	if (call.kind === "defense") {
		return defending(call.coverage);
	}
	if (call.kind === "play") {
		const snap = call.play ? { play: call.play } : undefined;
		return { playType: call.playType, snap };
	}
	return undefined;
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

type Step = IteratorResult<Omit<SheetPoint, "session" | "cards">, unknown>;

const sheets = ({ playbooks }: FieldEngine, session: number) => {
	const offense = playbooks.map(offenseCards);
	const defense = defenseCards();
	return (step: Step): SheetPoint | undefined =>
		step.done
			? undefined
			: {
					...step.value,
					session,
					cards:
						step.value.side === "offense" ? offense[step.value.o]! : defense,
				};
};

type Session = { coached: Coached; session: number };

// A game that stops at each of the coach's plays and goes on when told what to call
export const createLiveSession = (
	options: GameOptions,
	engine: FieldEngine,
	{ coached, session }: Session,
) => {
	const field = trackedResolver(options.gid, engine);
	const sim = new GameSim({ ...options, resolver: field.resolver, coached });
	const game = sim.play();
	let step = game.next();
	const read = reader(sim, field.tracks);
	const point = sheets(engine, session);
	const take = () => ({ ...read(), point: point(step) });
	const call = (sheet: SheetCall, asked: number) => {
		// Another tab can have started a game since this sheet was drawn
		if (asked !== session) {
			throw new Error("This exhibition is no longer waiting for a call");
		}
		if (!step.done) {
			step = game.next(answerOf(sheet));
		}
		return take();
	};
	return { sim, take, call };
};

export type LiveSession = ReturnType<typeof createLiveSession>;
