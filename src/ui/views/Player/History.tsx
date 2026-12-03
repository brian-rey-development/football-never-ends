import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import {
	Cluster,
	EmptyState,
	Key,
	KeyItem,
	Panel,
	SectionHeading,
	SplitBar,
	Stack,
	StatGrid,
	Table,
	useColumnSort,
	type Column,
	Tip,
	type Span,
	type StatItem,
	Text,
} from "@fne/ui";
import {
	type FootballProfile,
	type ProfileDevelopmentRow,
	rangeLabel,
} from "@fne/football";
import { Columns } from "@fne/ui";
import { niceDomain } from "@fne/ui";
import { Trend } from "../../components/domain/Trend.tsx";
import { positionName } from "./labels.ts";
import { money } from "../../components/domain/money.ts";

const DOMAIN_FLOOR = 20;
const DOMAIN_CEIL = 100;
const MISSED_HEIGHT = 150;
const ROOKIE_SEASONS = 1;
const TERM_COLUMNS = 2;
const TERM_COLUMNS_WITH_GUARANTEE = 3;

const devDomain = (profile: FootballProfile) => {
	const values = [
		...profile.development.flatMap((d) => [d.lo, d.hi]),
		...profile.ageBand.flatMap((b) => [b.p25, b.p75]),
	];
	const [lo, hi] = niceDomain(values, 4);
	return [Math.max(DOMAIN_FLOOR, lo), Math.min(DOMAIN_CEIL, hi)] as const;
};

// The grey band and the dashed line are the league at the position, which the key has to say or they read as the player's own
const DevKey = ({ band, pos }: { band: boolean; pos: string }) => (
	<Key>
		<KeyItem kind="band">
			<Tip tip={copy.grades.likelyTip}>
				{copy.player.development.scoutedRange}
			</Tip>
		</KeyItem>
		{band ? (
			<KeyItem kind="band" color="var(--surface-strong)">
				{fill(copy.player.development.positionMiddle, { pos })}
			</KeyItem>
		) : null}
		{band ? (
			<KeyItem kind="dashed">
				{fill(copy.player.development.positionMedian, { pos })}
			</KeyItem>
		) : null}
	</Key>
);

const devPoints = (profile: FootballProfile) =>
	profile.development.map((d) => ({
		x: d.age,
		est: d.est,
		lo: d.lo,
		hi: d.hi,
		label: fill(copy.player.development.pointLabel, {
			season: d.season,
			age: d.age,
		}),
	}));

const experienceValue = (profile: FootballProfile) => {
	if (profile.status === "prospect") {
		return copy.players.shared.none;
	}
	return profile.yearsInLeague <= ROOKIE_SEASONS
		? copy.player.development.rookie
		: countText(profile.yearsInLeague, copy.players.shared.units.season);
};

const contractTile = (profile: FootballProfile): StatItem[] => {
	const { exp, asking } = profile.contract;
	if (exp === undefined || profile.status === "retired") {
		return [];
	}
	return [
		{
			label: asking
				? copy.player.development.askingThrough
				: copy.player.development.contractExpires,
			value: exp,
		},
	];
};

const outlookTiles = (profile: FootballProfile, age: number): StatItem[] => [
	{ label: copy.terms.age.label, value: age },
	{
		label: copy.player.development.experience,
		value: experienceValue(profile),
	},
	...contractTile(profile),
];

export const Development = ({
	profile,
	height,
	span,
}: {
	profile: FootballProfile;
	height: number;
	span?: Span;
}) => {
	const age = profile.development.at(-1)?.age;
	if (age === undefined) {
		return (
			<Panel title={copy.player.development.curve} span={span}>
				<EmptyState>{copy.player.development.empty}</EmptyState>
			</Panel>
		);
	}
	const band = profile.ageBand.map((b) => ({
		x: b.age,
		lo: b.p25,
		mid: b.p50,
		hi: b.p75,
	}));
	const tiles = outlookTiles(profile, age);
	return (
		<Panel
			title={copy.player.development.curve}
			meta={positionName(profile.pos)}
			span={span}
		>
			<Stack>
				<div className="career-outlook-tiles">
					<StatGrid size="sm" columns={tiles.length} items={tiles} />
				</div>
				<DevKey band={band.length > 1} pos={profile.pos} />
				<Trend
					points={devPoints(profile)}
					band={band}
					yDom={devDomain(profile)}
					xLabel={String}
					xTitle={copy.terms.age.label}
					yTitle={copy.terms.ability.label}
					bandTip={(b) =>
						fill(copy.player.development.bandTip, {
							pos: profile.pos,
							lo: b.lo,
							hi: b.hi,
						})
					}
					height={height}
					label={copy.player.development.curve}
				/>
			</Stack>
		</Panel>
	);
};

const DEVELOPMENT_COLUMNS: Column<ProfileDevelopmentRow>[] = [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		sortValue: (row) => row.season,
		cell: (row) => row.season,
	},
	{
		key: "age",
		label: copy.terms.age.label,
		sortValue: (row) => row.age,
		cell: (row) => row.age,
	},
	{
		key: "ability",
		label: copy.terms.abilityRange.label,
		sortValue: (row) => row.est,
		cell: (row) => rangeLabel(row),
	},
];

export const DevelopmentTable = ({
	rows,
}: {
	rows: ProfileDevelopmentRow[];
}) => {
	const sorted = useColumnSort(rows, DEVELOPMENT_COLUMNS, {
		key: "season",
		dir: "desc",
	});
	return (
		<Panel title={copy.player.development.ratingHistory} span={4}>
			<Table
				columns={DEVELOPMENT_COLUMNS}
				rows={sorted.rows}
				rowKey={(row) => row.season}
				sort={sorted.sort}
			/>
		</Panel>
	);
};

const capParts = (profile: FootballProfile) => {
	const { salaryCap, capSpace = 0, capAfter, years } = profile.contract;
	const salary = years[0]?.amount ?? 0;
	const payroll = salaryCap - capSpace;
	const acquiring = capAfter !== undefined;
	return {
		others: acquiring ? payroll : payroll - salary,
		salary,
		left: acquiring ? capAfter : capSpace,
		total: Math.max(salaryCap, payroll + (acquiring ? salary : 0)),
	};
};

const CapBar = ({ profile }: { profile: FootballProfile }) => {
	const { others, salary, left } = capParts(profile);
	return (
		<Stack gap="xs">
			<SplitBar
				segments={[
					{
						value: Math.max(0, others),
						label: copy.players.shared.payroll,
						tone: "grey",
					},
					{
						value: Math.max(0, salary),
						label: copy.terms.player.label,
						tone: "accent",
					},
					{
						value: Math.max(0, left),
						label: copy.terms.capSpace.label,
						color: "var(--surface-strong)",
					},
				]}
			/>
			<Cluster spread>
				<Text tone="muted">
					{fill(copy.player.contract.payrollAmount, { amount: money(others) })}
				</Text>
				<Text tone="muted">
					{fill(copy.player.contract.playerAmount, { amount: money(salary) })}
				</Text>
				{left < 0 ? (
					<span className="ds-loss">
						{fill(copy.player.contract.overCap, { amount: money(-left) })}
					</span>
				) : (
					<Text tone="muted">
						{fill(copy.player.contract.capSpaceAmount, { amount: money(left) })}
					</Text>
				)}
			</Cluster>
		</Stack>
	);
};
const guaranteeTile = (
	guarantee: FootballProfile["contract"]["guarantee"],
): StatItem[] =>
	guarantee
		? [
				{
					label: copy.player.contract.guaranteedThru,
					tip: copy.player.contract.guaranteedThruTip,
					value:
						guarantee.through < guarantee.startSeason
							? copy.players.shared.none
							: guarantee.through,
				},
			]
		: [];

const termTiles = (profile: FootballProfile): StatItem[] => {
	const { years, exp, freeAgentAge, asking, guarantee } = profile.contract;
	const first = years[0];
	return [
		{
			label: asking
				? copy.player.contract.askingPerYear
				: copy.player.contract.perYear,
			value: first ? money(first.amount) : copy.players.shared.none,
			note:
				exp !== undefined
					? fill(copy.players.shared.through, { exp })
					: undefined,
		},
		{
			label: copy.player.contract.yearsRemaining,
			value: years.length,
			note:
				freeAgentAge !== undefined && !asking
					? fill(copy.player.contract.freeAgentAt, { age: freeAgentAge })
					: undefined,
		},
		...guaranteeTile(guarantee),
	];
};

export const ContractTerms = ({
	profile,
	span,
}: {
	profile: FootballProfile;
	span?: Span;
}) => (
	<Panel
		title={
			profile.contract.asking
				? copy.player.contract.demand
				: copy.player.contract.terms
		}
		span={span}
	>
		<StatGrid
			size="sm"
			columns={
				profile.contract.guarantee ? TERM_COLUMNS_WITH_GUARANTEE : TERM_COLUMNS
			}
			items={termTiles(profile)}
		/>
		{profile.contract.capSpace !== undefined ? (
			<>
				<SectionHeading>{copy.player.contract.capAllocation}</SectionHeading>
				<CapBar profile={profile} />
			</>
		) : null}
	</Panel>
);

const lastInjuryText = (profile: FootballProfile) => {
	const last = profile.availability.lastInjury;
	return last
		? fill(copy.player.availability.lastInjury, {
				type: last.type,
				season: last.season,
			})
		: undefined;
};

const healthTiles = (profile: FootballProfile): StatItem[] => {
	const a = profile.availability;
	return [
		{
			label: copy.terms.status.label,
			value:
				a.gamesRemaining > 0 ? (
					<span className="ds-loss">
						{fill(copy.players.shared.out, {
							games: countText(
								a.gamesRemaining,
								copy.players.shared.units.game,
							),
						})}
					</span>
				) : (
					copy.players.shared.healthy
				),
			note: lastInjuryText(profile),
		},
		{
			label: copy.players.shared.gamesMissed,
			value: a.gamesMissedCareer,
			note: countText(
				a.careerInjuries,
				copy.players.shared.units.careerInjury,
				copy.players.shared.units.careerInjuries,
			),
		},
	];
};

export const hasInjuryHistory = (profile: FootballProfile) =>
	profile.availability.careerInjuries > 0 ||
	profile.availability.gamesRemaining > 0;

const MissedChart = ({ profile }: { profile: FootballProfile }) => (
	<Columns
		columns={profile.availability.missedBySeason.map((row) => ({
			id: row.season,
			label: String(row.season),
			value: row.games,
			tip: (
				<>
					<b>{row.season}</b>
					{fill(copy.players.shared.gamesMissedCount, {
						games: countText(row.games, copy.players.shared.units.game),
					})}
				</>
			),
		}))}
		yLabel={copy.players.shared.gamesMissed}
		format={String}
		height={MISSED_HEIGHT}
		label={copy.player.availability.missedChart}
	/>
);

export const AvailabilityBlock = ({
	profile,
	span,
}: {
	profile: FootballProfile;
	span?: Span;
}) => (
	<Panel title={copy.player.availability.title} span={span}>
		<StatGrid size="sm" columns={2} items={healthTiles(profile)} />
		{profile.availability.missedBySeason.length > 0 ? (
			<MissedChart profile={profile} />
		) : null}
	</Panel>
);
