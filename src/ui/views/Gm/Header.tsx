import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { fullName, teamUrl } from "../../util/links.ts";
import { copy, fill } from "../../copy.ts";
import type { ReactNode } from "react";
import type { View } from "@fne/contract";
import {
	ButtonLink,
	EntityHeader,
	StatGrid,
	type DetailPair,
	type StatItem,
} from "@fne/ui";
import {
	age,
	BACKGROUND_LABEL,
	gamesPlayed,
	recordText,
	seasonsText,
	winRateText,
} from "./labels.ts";
import type { StrategyState } from "./useGmStrategy.ts";

type Props = Pick<View<"gm">, "gm" | "team" | "overview"> & {
	season: number;
	strategy: StrategyState;
	tabs: ReactNode;
};

const rosterUrl = (team: NonNullable<Props["team"]>) =>
	teamUrl("roster", team.tid);

const HEADER = copy.gm.header;

const tenureOf = ({ gm, team }: Props) =>
	team && gm.tenureStartSeason !== undefined ? gm.tenureStartSeason : undefined;

const leftText = ({ overview }: Props) => {
	const { seasons } = overview.job;
	return seasons === 0
		? HEADER.leftBeforeGame
		: fill(HEADER.leftAfter, { seasons: seasonsText(seasons) });
};

const factsOf = (props: Props): DetailPair[] => {
	const tenure = tenureOf(props);
	return [
		{
			label: HEADER.labels.role,
			value: props.team ? HEADER.general : HEADER.former,
		},
		{
			label: HEADER.labels.background,
			value: BACKGROUND_LABEL[props.gm.background],
		},
		{
			label: copy.terms.age.label,
			value: age(props.gm.born, props.season),
		},
		...(tenure === undefined
			? []
			: [{ label: HEADER.labels.since, value: tenure }]),
	];
};

const rosterBuilt = (strategy: StrategyState) => {
	if (strategy.status === "loading") {
		return "…";
	}
	const evidence = strategy.status === "ready" ? strategy.evidence : undefined;
	return evidence && evidence.rosterCount > 0
		? fill(copy.gm.header.rosterBuilt.value, {
				arrived: evidence.arrivedCount,
				count: evidence.rosterCount,
			})
		: copy.gm.none;
};

type Job = Props["overview"]["job"];

const jobItems = (job: Job): StatItem[] => {
	const played = gamesPlayed(job) > 0;
	return [
		{
			label: copy.terms.record.label,
			value: recordText(job),
			note: played
				? fill(copy.gm.header.record.wonShare, { rate: winRateText(job) ?? "" })
				: copy.gm.header.record.noGames,
		},
		{
			label: copy.gm.header.playoffs.label,
			value: job.playoffAppearances,
			note: played
				? fill(copy.gm.header.playoffs.note, {
						seasons: seasonsText(job.seasons),
					})
				: copy.gm.header.playoffs.none,
		},
		{
			label: copy.terms.titles.label,
			value: job.titles,
			note:
				job.titles === 1
					? copy.gm.header.championship
					: copy.gm.header.championships,
		},
	];
};

const assessment = ({ overview, strategy }: Props): StatItem[] => [
	...jobItems(overview.job),
	{
		label: copy.gm.header.rosterBuilt.label,
		value: rosterBuilt(strategy),
		note: copy.gm.header.rosterBuilt.note,
	},
];

const Portrait = ({ gm }: Pick<Props, "gm">) => (
	<div className="ds-portrait">
		<Avatar
			kind="staff"
			post="gm"
			person={{ ...gm, born: { year: gm.born } }}
		/>
	</div>
);

const JobContext = ({ team }: Pick<Props, "team">) =>
	team ? (
		<a href={rosterUrl(team)}>
			{team.region} {team.name}
		</a>
	) : (
		copy.gm.header.noTeam
	);

export const Header = (props: Props) => {
	const { gm, team } = props;
	return (
		<EntityHeader
			media={<Portrait gm={gm} />}
			context={<JobContext team={team} />}
			title={fullName(gm)}
			facts={factsOf(props)}
			details={tenureOf(props) === undefined ? [leftText(props)] : undefined}
			actions={
				team ? (
					<ButtonLink href={rosterUrl(team)}>
						{copy.gm.header.roster}
					</ButtonLink>
				) : null
			}
			summary={<StatGrid items={assessment(props)} />}
			tabs={props.tabs}
		/>
	);
};
