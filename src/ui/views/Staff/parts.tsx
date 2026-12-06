import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import {
	BarList,
	Cluster,
	GradeSegments,
	KeyValues,
	Pairs,
	Stack,
	Text,
	type BarRow,
	type DetailPair,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { StaffMember } from "../../util/flatFace/fromFace.ts";

export const ageOf = (born: { year: number }, season: number) =>
	season - born.year;

export type FactRow = { label: string; value: ReactNode };

export const FactRows = ({ rows }: { rows: FactRow[] }) => (
	<KeyValues items={rows} />
);

export const PersonBlock = ({
	person,
	kind,
	colors,
	abbrev,
	logo,
	season,
	name,
	meta,
	children,
}: {
	person: StaffMember;
	kind: "owner" | "coach";
	colors?: [string, string, string];
	abbrev?: string;
	logo?: string;
	season: number;
	name: ReactNode;
	meta: DetailPair[];
	children: ReactNode;
}) => (
	<Cluster gap="lg">
		<Avatar
			kind="staff"
			frame="lg"
			person={person}
			post={kind}
			colors={colors}
			abbrev={abbrev}
			logo={logo}
			season={season}
		/>
		<Stack gap="sm">
			<p>
				<strong>{name}</strong>
			</p>
			<Pairs rows={meta} />
			{children}
		</Stack>
	</Cluster>
);

type Grade = { stars: number; rank: number };

export const gradeRow = (
	key: string,
	label: string,
	grade: Grade | undefined,
	field: number,
): BarRow => ({
	key,
	label,
	bar: grade ? (
		<GradeSegments value={grade.stars} />
	) : (
		<Text tone="muted">{copy.staffTerms.grades.notGraded}</Text>
	),
	value: grade
		? fill(copy.staffTerms.grades.rank, { rank: grade.rank, count: field })
		: null,
});

// A hidden skill read as one to five stars with its place among the league's coaches, never as a number
export const GradeBars = ({
	rows,
	label,
}: {
	rows: BarRow[];
	label: string;
}) => (
	<BarList
		rows={rows}
		label={label}
		head={{
			bar: copy.staffTerms.grades.gradeHead,
			value: copy.staffTerms.grades.rankHead,
		}}
	/>
);
