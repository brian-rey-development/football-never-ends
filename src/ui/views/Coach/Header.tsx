import type { View } from "@fne/contract";
import {
	Button,
	Portrait,
	StatGrid,
	Text,
	recordText,
	type StatItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName, teamUrl } from "../../util/links.ts";
import { useTeamBrand } from "../../util/teamMark.ts";
import { CoachFace } from "./CoachFace.tsx";
import {
	BACKGROUND_LABEL,
	defenseLabel,
	offenseLabel,
	pctText,
	winPct,
} from "./labels.ts";

type Props = Pick<
	View<"coach">,
	"coach" | "age" | "placement" | "team" | "job" | "seasons" | "season"
> & {
	relationship: string | undefined;
	onMeet: (() => void) | undefined;
};

const LABELS = copy.coach.header.labels;

const Eyebrow = ({
	coach,
	placement,
	team,
}: Pick<Props, "coach" | "placement" | "team">) => {
	if (team) {
		return (
			<>
				<a href={teamUrl("roster", team.tid)}>
					{team.region} {team.name}
				</a>
				<Text tone="muted">{copy.staffTerms.role[coach.role]}</Text>
			</>
		);
	}
	switch (placement.status) {
		case "college":
			return fill(copy.coach.header.college, {
				program: placement.program ?? "",
			});
		case "available":
			return copy.coach.header.available;
		case "former":
			return copy.coach.header.former;
		default:
			return copy.coach.header.retired;
	}
};

const currentSeason = ({ team, seasons, season }: Props): StatItem[] => {
	if (!team) {
		return [];
	}
	const row = seasons.find((s) => s.season === season);
	return [
		{
			label: copy.coach.summary.season,
			value: row
				? recordText(row.won, row.lost, row.tied)
				: copy.staff.coach.noGames,
		},
	];
};

const summaryOf = (props: Props): StatItem[] => [
	...currentSeason(props),
	{
		label: copy.coach.summary.winPct,
		value: pctText(winPct(props.job)),
		tip: copy.coach.career.columns.pctTip,
	},
	{ label: copy.coach.summary.playoffs, value: props.job.playoffAppearances },
	{ label: copy.coach.summary.titles, value: props.job.titles },
	...(props.relationship
		? [{ label: copy.staffTerms.relationshipLabel, value: props.relationship }]
		: []),
];

const schemeFacts = ({ offense, defense }: Props["coach"]["scheme"]) => [
	...(offense
		? [{ label: LABELS.offense, value: offenseLabel({ offense }) }]
		: []),
	...(defense
		? [{ label: LABELS.defense, value: defenseLabel({ defense }) }]
		: []),
];

// The coach's identity band: face, where he works, his schemes, the meeting action when he is yours and his record in the job
export const useIdentity = (props: Props) => {
	const { coach, age } = props;
	return {
		brand: useTeamBrand(props.team?.tid),
		media: (
			<Portrait>
				<CoachFace
					person={{ ...coach, born: { year: coach.born } }}
					tid={props.team?.tid}
				/>
			</Portrait>
		),
		context: <Eyebrow {...props} />,
		name: fullName(coach),
		facts: [
			[
				{ label: LABELS.age, value: age },
				{
					label: LABELS.background,
					value: BACKGROUND_LABEL[coach.background],
				},
				...schemeFacts(coach.scheme),
			],
		],
		actions: props.onMeet ? (
			<Button variant="primary" onClick={props.onMeet}>
				{copy.meetings.hold}
			</Button>
		) : null,
		summary: <StatGrid items={summaryOf(props)} />,
	};
};
