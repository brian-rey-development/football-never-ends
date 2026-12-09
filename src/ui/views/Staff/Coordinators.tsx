import type { View } from "@fne/contract";
import { Pairs, Panel, Stack, Text, TextLink } from "@fne/ui";
import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { tendencyPairs } from "../../components/tendencyPairs.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { Assessment } from "./parts.tsx";
import { useTeamDress } from "./useTeamDress.ts";

type Props = View<"staff">;
type Coordinator = NonNullable<Props["oc"] | Props["dc"]>;

type Entry = {
	role: "oc" | "dc";
	person: Coordinator;
	scheme: string;
};

const TEXT = copy.staff.coordinators;

const entriesOf = ({ oc, dc }: Props): Entry[] => {
	const { offenseShort, defenseShort } = copy.staffTerms;
	return [
		oc && {
			role: "oc" as const,
			person: oc,
			scheme: offenseShort[oc.scheme],
		},
		dc && {
			role: "dc" as const,
			person: dc,
			scheme: defenseShort[dc.scheme],
		},
	].filter((entry) => entry !== undefined);
};

const factsOf = ({ person, scheme }: Entry, season: number) => [
	{ label: TEXT.scheme, value: scheme },
	{ label: TEXT.age, value: season - person.born.year },
	{ label: TEXT.since, value: person.since },
	...tendencyPairs(person.tendencies),
];

type Dressed = {
	season: number;
	dress: ReturnType<typeof useTeamDress>;
};

const Face = ({ person, season, dress }: Dressed & { person: Coordinator }) => (
	<Avatar
		kind="staff"
		post="coach"
		person={person}
		season={season}
		frame="md"
		{...dress}
	/>
);

const Name = ({
	entry: { person, role },
	...dressed
}: Dressed & { entry: Entry }) => (
	<PersonLabel face={<Face person={person} {...dressed} />}>
		<TextLink href={helpers.leagueUrl(["coach", person.eid])}>
			{fullName(person)}
		</TextLink>
		<Text tone="muted" as="div">
			{copy.staffTerms.role[role]}
		</Text>
	</PersonLabel>
);

// Who runs each side of the ball, how each one decides and how the league grades him. A team without a head coach has none, so the panel goes with the coach
export const CoordinatorsPanel = (props: Props) => {
	const dress = useTeamDress(props.team.tid);
	const entries = entriesOf(props);
	return entries.length === 0 ? null : (
		<Panel title={TEXT.title}>
			<Stack>
				{entries.map((entry) => (
					<Stack key={entry.role}>
						<Name entry={entry} season={props.season} dress={dress} />
						<Pairs rows={factsOf(entry, props.season)} />
						<Assessment staffRole={entry.role} coach={entry.person} />
					</Stack>
				))}
			</Stack>
		</Panel>
	);
};
