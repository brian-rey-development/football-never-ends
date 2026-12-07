import type { TeamNum } from "@fne/football";
import type { Play } from "../../util/matchCenter/index.ts";
import { describePlay } from "./feedText.ts";
import { periodLabel, type TeamLabel } from "./format.ts";
import type { BoxTeam } from "./BoxScore.tsx";
import { ScoringList, ScoringRow } from "@fne/ui";
import { copy } from "../../copy.ts";

type Teams = readonly [BoxTeam, BoxTeam];

type Entry = { play: Play; extra: Play | undefined };

const scored = (play: Play) => play.points[0] + play.points[1] > 0;

// A pick six or a safety scores for the defense, so the scorer is whoever gained points, not the offense
const scorer = (play: Play): TeamNum => (play.points[0] > 0 ? 0 : 1);

// The try after a touchdown belongs to that score, so it is folded into the touchdown's line instead of standing alone
const scoringEntries = (plays: readonly Play[]): Entry[] =>
	plays.reduce<Entry[]>((entries, play) => {
		const last = entries.at(-1);
		if (play.kind === "conversion" && last?.play.touchdown && !last.extra) {
			return [...entries.slice(0, -1), { ...last, extra: play }];
		}
		return scored(play) ? [...entries, { play, extra: undefined }] : entries;
	}, []);

const scoreAfter = ({ play, extra }: Entry) => {
	const last = extra ?? play;
	return [0, 1].map((t) => last.scoreBefore[t]! + last.points[t]!);
};

const labels = (teams: Teams): readonly [TeamLabel, TeamLabel] => [
	teams[0],
	teams[1],
];

const Row = ({
	entry,
	teams,
	numPeriods,
}: {
	entry: Entry;
	teams: Teams;
	numPeriods: number;
}) => {
	const { play, extra } = entry;
	const t = scorer(play);
	const team = teams[t];
	const [home, away] = scoreAfter(entry);
	const tryText = extra ? describePlay(extra, labels(teams))?.title : undefined;
	return (
		<ScoringRow
			side={t}
			period={periodLabel(play.quarter, numPeriods)}
			logo={team.imgURL ? (team.imgURLSmall ?? team.imgURL) : undefined}
			title={describePlay(play, labels(teams))?.title ?? team.abbrev}
			extra={tryText}
			away={away}
			home={home}
		/>
	);
};

export const ScoringSummary = ({
	plays,
	teams,
	numPeriods,
}: {
	plays: readonly Play[];
	teams: Teams;
	numPeriods: number;
}) => {
	const entries = scoringEntries(plays);
	return (
		<ScoringList
			title={copy.liveGame.scoring.title}
			empty={entries.length === 0 ? copy.liveGame.scoring.none : undefined}
		>
			{entries.map((entry) => (
				<Row
					key={entry.play.id}
					entry={entry}
					teams={teams}
					numPeriods={numPeriods}
				/>
			))}
		</ScoringList>
	);
};
