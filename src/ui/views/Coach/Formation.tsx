import type {
	CoachScheme,
	DefenseScheme,
	OffenseScheme,
} from "../../../common/executiveTypes.ts";
import { copy } from "../../copy.ts";

// Two rows per side, the front line over its support, so each scheme reads as a different shape
const OFFENSE_ROWS: Record<OffenseScheme, readonly number[]> = {
	westCoast: [4, 3],
	airRaid: [5, 2],
	spread: [5, 3],
	proStyle: [4, 3],
	powerRun: [3, 4],
};

const DEFENSE_ROWS: Record<DefenseScheme, readonly number[]> = {
	fourThree: [4, 3],
	threeFour: [3, 4],
	nickel: [4, 3],
};

const WIDTH = 200;
const ROW_GAP = 26;
const TOP = 12;
const MAX_SPACING = 32;
const RADIUS = 5.5;

const xs = (count: number) => {
	const spacing = Math.min(MAX_SPACING, (WIDTH - 20) / count);
	return Array.from(
		{ length: count },
		(_, i) => WIDTH / 2 + (i - (count - 1) / 2) * spacing,
	);
};

type Dot = "offense" | "defense" | "support";

const DOT_CLASS: Record<Dot, string> = {
	offense: "cp-dot-off",
	defense: "cp-dot-def",
	support: "cp-dot-def cp-dot-soft",
};

const Row = ({ count, y, dot }: { count: number; y: number; dot: Dot }) => (
	<>
		{xs(count).map((x) => (
			<circle key={x} cx={x} cy={y} r={RADIUS} className={DOT_CLASS[dot]} />
		))}
	</>
);

type Alignment = {
	offense: readonly number[];
	defense: readonly number[];
};

const rowsOf = ({ offense, defense }: Partial<CoachScheme>): Alignment => ({
	offense: offense ? OFFENSE_ROWS[offense] : [],
	defense: defense ? DEFENSE_ROWS[defense] : [],
});

// A representative alignment around the line of scrimmage, not a play from the game. A coordinator shows only his side of the line
export const Formation = ({ scheme }: { scheme: Partial<CoachScheme> }) => {
	const { offense, defense } = rowsOf(scheme);
	const lineY =
		offense.length > 0 ? TOP + offense.length * ROW_GAP - ROW_GAP / 2 : TOP / 2;
	const height = lineY + defense.length * ROW_GAP + TOP / 2;
	return (
		<svg
			className="cp-formation"
			viewBox={`0 0 ${WIDTH} ${height}`}
			role="img"
			aria-label={copy.coach.philosophy.alignment}
		>
			{offense.map((count, i) => (
				<Row key={`o${i}`} count={count} y={TOP + i * ROW_GAP} dot="offense" />
			))}
			<line className="cp-scrimmage" x1="0" x2={WIDTH} y1={lineY} y2={lineY} />
			{defense.map((count, i) => (
				<Row
					key={`d${i}`}
					count={count}
					y={lineY + ROW_GAP * (i + 0.8)}
					dot={i === 0 ? "defense" : "support"}
				/>
			))}
		</svg>
	);
};
