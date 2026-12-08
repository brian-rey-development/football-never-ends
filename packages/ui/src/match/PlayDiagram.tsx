// Yards forward of the ball and across the field
type Point = readonly [number, number];

export type Diagram = {
	own: readonly Point[];
	other: readonly Point[];
	blockers: readonly Point[];
	lines: readonly {
		role: "route" | "back" | "run" | "fake" | "rush" | "man";
		points: readonly Point[];
	}[];
	zones: readonly { at: Point; deep: boolean }[];
};

const WIDTH = 168;
const HEIGHT = 118;
const PER_YARD_ACROSS = 3.2;
const PER_YARD_UP = 3.3;
const BALL_Y = 84;
const YARD_LINES = [-5, 0, 5, 10, 15, 20, 25];
const ARROW = { long: 5, wide: 3 };
const AHEAD = { least: 9, most: 25, margin: 3 };

const x = (across: number) => WIDTH / 2 + across * PER_YARD_ACROSS;
const y = (forward: number) => BALL_Y - forward * PER_YARD_UP;
const onCard = ([forward, across]: Point) =>
	[x(across), y(forward)] as [number, number];

// The turf runs past both edges of the drawing, so a card wider than the play is still all field
const Field = ({ toGo }: { toGo: number }) => (
	<>
		<rect
			className="turf"
			x={-WIDTH}
			y={-HEIGHT}
			width={WIDTH * 3}
			height={HEIGHT * 3}
		/>
		{YARD_LINES.map((yard) => (
			<line
				key={yard}
				className={yard === 0 ? "scrimmage" : "yard"}
				x1={-WIDTH}
				x2={WIDTH * 2}
				y1={y(yard)}
				y2={y(yard)}
			/>
		))}
		{toGo < YARD_LINES.at(-1)! ? (
			<line
				className="gain"
				x1={-WIDTH}
				x2={WIDTH * 2}
				y1={y(toGo)}
				y2={y(toGo)}
			/>
		) : null}
	</>
);

const arrowHead = (from: [number, number], tip: [number, number]) => {
	const [dx, dy] = [tip[0] - from[0], tip[1] - from[1]];
	const length = Math.hypot(dx, dy) || 1;
	const [ux, uy] = [dx / length, dy / length];
	const base = [tip[0] - ux * ARROW.long, tip[1] - uy * ARROW.long];
	return [
		`${tip[0] + ux},${tip[1] + uy}`,
		`${base[0]! - uy * ARROW.wide},${base[1]! + ux * ARROW.wide}`,
		`${base[0]! + uy * ARROW.wide},${base[1]! - ux * ARROW.wide}`,
	].join(" ");
};

const Path = ({ role, points }: Diagram["lines"][number]) => {
	const marks = points.map(onCard);
	return (
		<g className={role}>
			<polyline points={marks.map((m) => m.join(",")).join(" ")} />
			{role === "man" ? null : (
				<polygon points={arrowHead(marks.at(-2)!, marks.at(-1)!)} />
			)}
		</g>
	);
};

const Block = ({ at }: { at: Point }) => {
	const [px, py] = onCard(at);
	return <path className="block" d={`M${px} ${py - 4}v-6m-2.5 0h5`} />;
};

// Where the drawing starts: just past the farthest thing the play does, so a run is not lost under twenty empty yards
const topOf = ({ own, lines, zones }: Diagram, toGo: number) => {
	const ahead = [
		...own,
		...lines.flatMap((line) => line.points),
		...zones.map((zone) => zone.at),
	].map(([forward]) => forward);
	const line = toGo < AHEAD.most ? toGo : 0;
	const far = Math.max(AHEAD.least, line, ...ahead);
	return y(Math.min(AHEAD.most, far + AHEAD.margin));
};

const Zones = ({ zones }: Pick<Diagram, "zones">) =>
	zones.map(({ at, deep }) => (
		<ellipse
			key={at.join()}
			className={deep ? "zone deep" : "zone"}
			cx={x(at[1])}
			cy={y(at[0])}
			rx={deep ? 27 : 19}
			ry={deep ? 11 : 8}
		/>
	));

const Men = ({
	at,
	className,
	r,
}: {
	at: Diagram["own"];
	className: string;
	r: number;
}) =>
	at.map((man) => (
		<circle
			key={man.join()}
			className={className}
			cx={x(man[1])}
			cy={y(man[0])}
			r={r}
		/>
	));

// The play as a coach's card draws it, the called side's men solid and the other side faint
export const PlayDiagram = ({
	art,
	toGo,
	defense = false,
}: {
	art: Diagram;
	toGo: number;
	defense?: boolean;
}) => {
	const top = topOf(art, toGo);
	const box = `0 ${top} ${WIDTH} ${HEIGHT - top}`;
	return (
		<svg className="mc-diagram" viewBox={box} aria-hidden>
			<Field toGo={toGo} />
			<Zones zones={art.zones} />
			{art.blockers.map((at) => (
				<Block key={at.join()} at={at} />
			))}
			{art.lines.map((line) => (
				<Path key={line.points.join()} {...line} />
			))}
			<Men at={art.other} className="them" r={3} />
			<Men at={art.own} className={defense ? "us def" : "us"} r={3.4} />
		</svg>
	);
};
