import { last } from "@fne/kernel";
import {
	Pairs,
	Table,
	TeamMark,
	Text,
	type Column,
	type DetailPair,
} from "@fne/ui";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import type { Player } from "../../../common/types/player.ts";
import { PlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { processPlayerStats } from "../../util/processPlayerStats.ts";

const NUM_PLAYERS_TO_SHOW = 9;

type Preview = {
	t: ExhibitionTeam | undefined;
	healInjuries: boolean;
};

export const TeamLogo = ({ t }: { t: ExhibitionTeam }) => (
	<TeamMark team={{ ...t, color: t.colors?.[0] }} size="lg" />
);

const ovrOf = ({ t, healInjuries }: Preview & { t: ExhibitionTeam }) =>
	healInjuries ? t.ovrHealthy : t.ovr;

const summaryPairs = ({ t, healInjuries }: Preview & { t: ExhibitionTeam }) => {
	const pairs: DetailPair[] = [
		{ label: copy.exhibition.ovr, value: ovrOf({ t, healInjuries }) },
	];
	if (t.seasonInfo) {
		pairs.push({
			label: copy.terms.record.label,
			value:
				t.seasonInfo.roundsWonText === undefined
					? helpers.formatRecord(t.seasonInfo)
					: `${helpers.formatRecord(t.seasonInfo)}, ${t.seasonInfo.roundsWonText}`,
		});
	}
	return pairs;
};

export const TeamSummary = ({ t, healInjuries }: Preview) =>
	t ? <Pairs rows={summaryPairs({ t, healInjuries })} /> : null;

const keyStatsOf = (p: Player) => {
	const stats = p.stats.at(-1);
	if (!stats || stats.gp === undefined || stats.gp === 0) {
		return null;
	}
	return processPlayerStats(stats, ["keyStats"]).keyStats;
};

type Context = { healInjuries: boolean; season: number };

const columns = ({ healInjuries, season }: Context): Column<Player>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		fill: true,
		cell: (p) => (
			<PlayerNameLabels
				pid={p.pid}
				firstName={p.firstName}
				lastName={p.lastName}
				jerseyNumber={p.stats.at(-1)?.jerseyNumber ?? p.jerseyNumber}
				skills={last(p.ratings).skills}
				injury={healInjuries ? undefined : p.injury}
				fullNames
				disableNameLink
				season={season}
			/>
		),
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (p) => last(p.ratings).pos,
	},
	{ key: "ovr", label: copy.exhibition.ovr, cell: (p) => last(p.ratings).ovr },
	{
		key: "stats",
		label: copy.exhibition.keyStats,
		align: "left",
		cell: (p) => {
			const stats = keyStatsOf(p);
			return stats ? <Text tone="muted">{stats}</Text> : null;
		},
	},
];

export const TopPlayers = ({
	t,
	healInjuries,
	season,
}: Preview & { season: number }) => (
	<Table
		columns={columns({ healInjuries, season })}
		rows={t?.players.slice(0, NUM_PLAYERS_TO_SHOW) ?? []}
		rowKey={(p) => p.pid}
		hideEmptyColumns
		empty={copy.exhibition.loading}
	/>
);
