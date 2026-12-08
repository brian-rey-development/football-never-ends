import type { View } from "@fne/contract";
import { Panel, Table, Text, type Column } from "@fne/ui";
import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { useTeamDress } from "./useTeamDress.ts";

type Props = View<"staff">;
type Coordinator = NonNullable<Props["oc"] | Props["dc"]>;

type Row = {
	role: "oc" | "dc";
	person: Coordinator;
	scheme: string;
};

const TEXT = copy.staff.coordinators;

const rowsOf = ({ oc, dc }: Props): Row[] => {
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
	].filter((row) => row !== undefined);
};

const factColumns = (season: number): Column<Row>[] => [
	{
		key: "scheme",
		label: TEXT.columns.scheme,
		align: "left",
		cell: (row) => row.scheme,
	},
	{
		key: "age",
		label: TEXT.columns.age,
		cell: (row) => season - row.person.born.year,
	},
	{
		key: "since",
		label: TEXT.columns.since,
		cell: (row) => row.person.since,
	},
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

const NameCell = ({
	row: { person, role },
	...dressed
}: Dressed & { row: Row }) => (
	<PersonLabel face={<Face person={person} {...dressed} />}>
		<strong>{fullName(person)}</strong>
		<Text tone="muted" as="div">
			{copy.staffTerms.coordinator[role]}
		</Text>
	</PersonLabel>
);

const nameColumn = ({ season, dress }: Dressed): Column<Row> => ({
	key: "name",
	label: TEXT.columns.name,
	align: "left",
	fill: true,
	cell: (row) => <NameCell row={row} season={season} dress={dress} />,
});

// Who runs each side of the ball. A team without a head coach has none, so the panel goes with the coach
export const CoordinatorsPanel = (props: Props) => {
	const dress = useTeamDress(props.team.tid);
	const rows = rowsOf(props);
	return rows.length === 0 ? null : (
		<Panel title={TEXT.title} flush>
			<Table
				columns={[
					nameColumn({ season: props.season, dress }),
					...factColumns(props.season),
				]}
				rows={rows}
				rowKey={(row) => row.role}
			/>
		</Panel>
	);
};
