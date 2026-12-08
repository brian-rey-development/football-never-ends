import { useEffect, useRef, useState } from "react";
import { Button, Cluster, Stack, Text } from "@fne/ui";
import type {
	CoverageCall,
	PlayFamily,
	SheetCall,
	SheetPoint,
} from "../../../common/liveCall.ts";
import { copy, fill } from "../../copy.ts";
import {
	formatDownAndDistance,
	scrimmageToFieldPos,
} from "../../util/playback/downAndDistance.ts";

const PLAY_CLOCK_SECONDS = 25;
const SECOND_MS = 1000;
const RUNS: readonly PlayFamily[] = ["inside", "outside"];
const PASSES: readonly PlayFamily[] = ["quick", "mid", "deep"];
const KICKS = [
	"fieldGoal",
	"punt",
	"extraPoint",
	"twoPointConversion",
] as const;
const COVERAGES = Object.keys(copy.liveGame.sheet.coverages) as CoverageCall[];
const text = copy.liveGame.sheet;

type Send = (call: SheetCall) => void;
type Choice = { label: string; call: SheetCall };

const usePlayClock = (running: boolean, onExpire: () => void) => {
	const [seconds, setSeconds] = useState(PLAY_CLOCK_SECONDS);
	const expire = useRef(onExpire);
	useEffect(() => {
		expire.current = onExpire;
	}, [onExpire]);
	useEffect(() => {
		if (!running) {
			return undefined;
		}
		if (seconds === 0) {
			expire.current();
			return undefined;
		}
		const timer = window.setTimeout(() => setSeconds((s) => s - 1), SECOND_MS);
		return () => window.clearTimeout(timer);
	}, [running, seconds]);
	return seconds;
};

const familyChoices = (
	playType: "run" | "pass",
	families: readonly PlayFamily[],
): Choice[] =>
	families.map((family) => ({
		label: text.families[family],
		call: { kind: "play", playType, family },
	}));

const offenseRows = ({ options }: SheetPoint) => {
	const kicks: Choice[] = KICKS.filter((k) => options.includes(k)).map(
		(playType) => ({
			label: text.plays[playType],
			call: { kind: "play", playType },
		}),
	);
	const scrimmage = options.includes("run")
		? [
				{ label: text.run, choices: familyChoices("run", RUNS) },
				{ label: text.pass, choices: familyChoices("pass", PASSES) },
			]
		: [];
	return [...scrimmage, { label: text.special, choices: kicks }];
};

const defenseRows = () => [
	{
		label: text.coverage,
		choices: COVERAGES.map((coverage): Choice => ({
			label: text.coverages[coverage],
			call: { kind: "defense", coverage },
		})),
	},
];

const Row = ({
	label,
	choices,
	busy,
	onCall,
}: {
	label: string;
	choices: Choice[];
	busy: boolean;
	onCall: Send;
}) => (
	<Cluster gap="sm">
		<Text tone="sub">{label}</Text>
		{choices.map((choice) => (
			<Button
				key={choice.label}
				busy={busy}
				onClick={() => onCall(choice.call)}
			>
				{choice.label}
			</Button>
		))}
	</Cluster>
);

type Teams = readonly { abbrev: string }[];

const titleOf = (point: SheetPoint, teams: Teams) => {
	if (point.try) {
		return point.side === "offense" ? text.try : text.tryDefense;
	}
	const own = teams[point.o]!.abbrev;
	const opp = teams[point.o === 0 ? 1 : 0]!.abbrev;
	const down = formatDownAndDistance(point.down, point.toGo, point.scrimmage);
	const pos = scrimmageToFieldPos(point.scrimmage, own, opp);
	return fill(text[point.side], {
		situation: fill(copy.liveGame.play.situation, { down, pos }),
	});
};

const suggestionOf = ({ suggested }: SheetPoint) => {
	const plays: Record<string, string> = text.plays;
	return suggested
		? fill(text.suggests, { play: plays[suggested] ?? suggested })
		: text.coordinator;
};

type Props = {
	point: SheetPoint;
	teams: Teams;
	busy: boolean;
	paused: boolean;
	onCall: Send;
};

export const PlaySheet = ({ point, teams, busy, paused, onCall }: Props) => {
	const takeCoordinator = () => onCall({ kind: "coordinator" });
	const seconds = usePlayClock(!paused && !busy, takeCoordinator);
	const rows = point.side === "offense" ? offenseRows(point) : defenseRows();
	return (
		<section aria-label={text.label}>
			<Stack gap="sm">
				<Cluster gap="md">
					<strong>{titleOf(point, teams)}</strong>
					<Text tone="sub">{fill(text.clock, { seconds })}</Text>
				</Cluster>
				{rows
					.filter((row) => row.choices.length > 0)
					.map((row) => (
						<Row key={row.label} {...row} busy={busy} onCall={onCall} />
					))}
				<Cluster gap="sm">
					<Button variant="primary" busy={busy} onClick={takeCoordinator}>
						{suggestionOf(point)}
					</Button>
				</Cluster>
			</Stack>
		</section>
	);
};
