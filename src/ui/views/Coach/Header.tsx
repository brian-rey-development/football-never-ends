import type { View } from "@fne/contract";
import {
	Button,
	EntityHeader,
	StatGrid,
	Text,
	recordText,
	type EntityBrand,
	type StatItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName, teamUrl } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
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

const ROLE = copy.coach.header.role;
const LABELS = copy.coach.header.labels;

const Eyebrow = ({ placement, team }: Pick<Props, "placement" | "team">) => {
	if (team) {
		return (
			<>
				<a href={teamUrl("roster", team.tid)}>
					{team.region} {team.name}
				</a>
				<Text tone="muted">{ROLE}</Text>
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

const useBrand = (team: Props["team"]): EntityBrand | undefined => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = team ? teamInfoCache[team.tid] : undefined;
	const colors = info?.colors;
	return team && info && colors
		? {
				colors,
				mark: {
					abbrev: team.abbrev,
					imgURL: info.imgURL,
					imgURLSmall: info.imgURLSmall,
					color: colors[0],
				},
				watermark: team.abbrev,
			}
		: undefined;
};

export const Header = (props: Props) => {
	const { coach, age } = props;
	const brand = useBrand(props.team);
	return (
		<EntityHeader
			brand={brand}
			media={
				<div className="ds-portrait">
					<CoachFace
						person={{ ...coach, born: { year: coach.born } }}
						tid={props.team?.tid}
					/>
				</div>
			}
			context={<Eyebrow {...props} />}
			title={fullName(coach)}
			facts={[
				[
					{ label: LABELS.age, value: age },
					{
						label: LABELS.background,
						value: BACKGROUND_LABEL[coach.background],
					},
					{ label: LABELS.offense, value: offenseLabel(coach.scheme) },
					{ label: LABELS.defense, value: defenseLabel(coach.scheme) },
				],
			]}
			actions={
				props.onMeet ? (
					<Button variant="primary" onClick={props.onMeet}>
						{copy.meetings.hold}
					</Button>
				) : null
			}
			summary={<StatGrid items={summaryOf(props)} />}
		/>
	);
};
