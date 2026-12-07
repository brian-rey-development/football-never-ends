import {
	Brief,
	GlyphSheet,
	Icon,
	LeaderCell,
	Panel,
	ProductionLine,
	ProspectBoard,
	ProspectCell,
	RadiusSamples,
	ScoreSection,
	ScoreSections,
	ScoreTile,
	SeriesDot,
	SeriesPath,
	SpaceStep,
	StarRating,
	Swatch,
	SwatchGroup,
	Table,
	TeamLabel,
	TeamMark,
	Text,
	TypeSpecimen,
	UnderMark,
	WideOnly,
	type Column,
	type MarkTeam,
	type TileSide,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.collegeParts;

const OREGON: MarkTeam = { abbrev: "ORE", color: "#154733" };
const OHIO_STATE: MarkTeam = { abbrev: "OSU", color: "#bb0000" };
const HREF = "#college";
const STARS = 4;
const MAX_STARS = 5;
const LOSS_TACKLES = 6;

const AWAY: TileSide = {
	team: OREGON,
	name: TEXT.tiles.awayName,
	href: HREF,
	record: TEXT.tiles.awayRecord,
	points: 24,
	rank: { value: 3, label: TEXT.tiles.awayRank },
};

const HOME: TileSide = {
	team: OHIO_STATE,
	name: TEXT.tiles.homeName,
	href: HREF,
	record: TEXT.tiles.homeRecord,
	points: 31,
	rank: { value: 1, label: TEXT.tiles.homeRank },
};

const Tiles = () => (
	<Panel title={TEXT.title} meta={TEXT.meta} span={6}>
		<ScoreSections>
			<ScoreSection heading={TEXT.tiles.heading}>
				<ScoreTile
					away={AWAY}
					home={HOME}
					kind={TEXT.tiles.kind}
					box={{
						href: HREF,
						text: TEXT.tiles.boxScore,
						label: TEXT.tiles.boxLabel,
					}}
				/>
			</ScoreSection>
		</ScoreSections>
	</Panel>
);

type Prospect = { pid: number; name: string; sub: string; tackles: number };

const PROSPECTS: Prospect[] = [
	{ pid: 1, name: TEXT.board.first, sub: TEXT.board.firstSub, tackles: 23 },
	{ pid: 2, name: TEXT.board.second, sub: TEXT.board.secondSub, tackles: 9 },
];

const PROSPECT_COLUMNS: Column<Prospect>[] = [
	{
		key: "rank",
		label: TEXT.board.rank,
		align: "left",
		cell: (row) => row.pid,
	},
	{
		key: "player",
		label: TEXT.board.player,
		align: "left",
		cell: (row) => (
			<ProspectCell
				mark={<TeamMark team={OHIO_STATE} size="sm" />}
				flag={<Icon name="star" label={TEXT.board.watch} />}
			>
				<a href={HREF}>{row.name}</a>
				<Text tone="sub">{row.sub}</Text>
			</ProspectCell>
		),
	},
	{
		key: "season",
		label: TEXT.board.season,
		align: "left",
		cell: (row) => (
			<ProductionLine
				parts={[
					{ value: row.tackles, unit: TEXT.board.tackles },
					{ value: LOSS_TACKLES, unit: TEXT.board.tacklesForLoss },
				]}
				separator={TEXT.board.separator}
			/>
		),
	},
];

const Board = () => (
	<Panel title={TEXT.board.title} meta={TEXT.board.meta} span={6} flush>
		<ProspectBoard>
			<Table
				dense
				columns={PROSPECT_COLUMNS}
				rows={PROSPECTS}
				rowKey={(row) => row.pid}
			/>
		</ProspectBoard>
	</Panel>
);

const Programs = () => (
	<Panel title={TEXT.programs.title} meta={TEXT.programs.meta} span={6}>
		<LeaderCell mark={<TeamMark team={OREGON} size="sm" />}>
			<a href={HREF}>{TEXT.programs.leader}</a>
			<Text tone="sub">{TEXT.programs.leaderSub}</Text>
		</LeaderCell>
		<div>
			<StarRating count={STARS} max={MAX_STARS} label={TEXT.programs.stars} />
		</div>
		<div>
			<TeamLabel team={OHIO_STATE} name={TEXT.programs.name} href={HREF} />
			<UnderMark>{TEXT.programs.under}</UnderMark>
		</div>
	</Panel>
);

const Narrow = () => (
	<Panel title={TEXT.brief.title} meta={TEXT.brief.meta} span={6}>
		<p>
			<Brief full={TEXT.brief.rankFull} brief={TEXT.brief.rankBrief} />
		</p>
		<p>
			<Brief full={TEXT.brief.teamFull} brief={TEXT.brief.teamBrief} />
		</p>
		<p>
			<WideOnly>{TEXT.brief.conference}</WideOnly>
		</p>
	</Panel>
);

const SPACES = ["space-1", "space-3", "space-5"];
const RADII = ["radius-sm", "radius-md", "radius-lg"];
const TYPE_WEIGHT = 400;

const Specimens = () => (
	<Panel title={TEXT.specimens.title} meta={TEXT.specimens.meta} span={6}>
		<SwatchGroup title={TEXT.specimens.group}>
			<Swatch token="ink" />
			<Swatch token="ink-3" />
		</SwatchGroup>
		<TypeSpecimen step="md" usage={TEXT.specimens.role} weight={TYPE_WEIGHT}>
			{TEXT.specimens.sample}
		</TypeSpecimen>
		{SPACES.map((token) => (
			<SpaceStep key={token} token={token} />
		))}
		<RadiusSamples tokens={RADII} />
		<GlyphSheet>
			<Icon name="star" label={TEXT.specimens.glyph} />
		</GlyphSheet>
	</Panel>
);

const SERIES_POINTS = [
	[10, 60],
	[50, 40],
	[90, 20],
] as const;

const SERIES_PATH = SERIES_POINTS.map(
	([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`,
).join("");

const Series = () => (
	<Panel title={TEXT.series.title} meta={TEXT.series.meta} span={6}>
		<svg viewBox="0 0 100 80" role="img" aria-label={TEXT.series.label}>
			<SeriesPath d={SERIES_PATH} />
			{SERIES_POINTS.map(([x, y]) => (
				<SeriesDot key={x} cx={x} cy={y} />
			))}
		</svg>
	</Panel>
);

export const CollegeParts = () => (
	<>
		<Tiles />
		<Board />
		<Programs />
		<Narrow />
		<Specimens />
		<Series />
	</>
);
