import type { Player } from "../../../common/types/player.ts";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import { PlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { helpers } from "../../util/helpers.ts";
import { processPlayerStats } from "../../util/processPlayerStats.ts";
import { copy } from "../../copy.ts";
import { range } from "../../../common/utils.ts";
import { last } from "@fne/kernel";

// The best players of the team
const NUM_PLAYERS_TO_SHOW = 9;
const FIRST_COMPACT_ROW = 5;

const playerRowClassName = (i: number) => {
	if (i === 0) {
		return;
	}

	if (i < FIRST_COMPACT_ROW) {
		return "mt-1";
	}

	return "mt-1 d-none d-sm-block";
};

const PlayerStatsSummary = ({
	stats,
}: {
	stats: Player["stats"][number] | undefined;
}) => {
	if (!stats || stats.gp === undefined || stats.gp === 0) {
		return <br />;
	}

	const processed = processPlayerStats(stats, ["keyStats"]);
	return processed.keyStats;
};

export const TeamSummary = ({
	t,
	healInjuries,
}: {
	t: ExhibitionTeam | undefined;
	healInjuries: boolean;
}) => {
	let record;
	if (t?.seasonInfo) {
		record = helpers.formatRecord(t.seasonInfo);
	}

	return (
		<div className="d-flex my-2">
			<div
				style={{ width: 128, height: 128 }}
				className="d-flex align-items-center justify-content-center"
			>
				{t?.imgURL ? (
					<img
						className="mw-100 mh-100"
						src={t.imgURL}
						alt={copy.exhibition.teamLogo}
					/>
				) : null}
			</div>
			{t ? (
				<div className="ms-2" style={{ marginTop: 22 }}>
					<h2>
						{healInjuries ? t.ovrHealthy : t.ovr} {copy.exhibition.ovr}
					</h2>
					{t.seasonInfo ? (
						<>
							<h2 className="mb-0">{record}</h2>
							{t.seasonInfo.roundsWonText !== undefined
								? helpers.upperCaseFirstLetter(t.seasonInfo.roundsWonText)
								: null}
						</>
					) : null}
				</div>
			) : null}
		</div>
	);
};

const PlayerRow = ({
	p,
	index,
	healInjuries,
	season,
}: {
	p: Player;
	index: number;
	healInjuries: boolean;
	season: number;
}) => {
	const stats = p.stats.at(-1);
	const ratings = last(p.ratings);

	return (
		<li className={playerRowClassName(index)}>
			<PlayerNameLabels
				pid={p.pid}
				firstName={p.firstName}
				lastName={p.lastName}
				jerseyNumber={p.stats.at(-1)?.jerseyNumber ?? p.jerseyNumber}
				skills={ratings.skills}
				injury={healInjuries ? undefined : p.injury}
				fullNames
				disableNameLink
				season={season}
			/>{" "}
			<span className="text-body-secondary">-</span> {ratings.pos}{" "}
			<span className="text-body-secondary">-</span> {ratings.ovr}{" "}
			{copy.exhibition.ovr}
			<div className="exhibition-stats text-body-secondary">
				<PlayerStatsSummary stats={stats} />
			</div>
		</li>
	);
};

export const TopPlayers = ({
	t,
	healInjuries,
	season,
}: {
	t: ExhibitionTeam | undefined;
	healInjuries: boolean;
	season: number;
}) => {
	const players = t?.players.slice(0, NUM_PLAYERS_TO_SHOW) ?? [];

	return (
		<ul className="list-unstyled mb-0">
			{players.map((p, i) => (
				<PlayerRow
					key={p.pid}
					p={p}
					index={i}
					healInjuries={healInjuries}
					season={season}
				/>
			))}
			{range(NUM_PLAYERS_TO_SHOW - players.length).map((j) => {
				const i = players.length + j;
				return (
					<li key={i} className={playerRowClassName(i)}>
						<br />
						<br />
					</li>
				);
			})}
		</ul>
	);
};
