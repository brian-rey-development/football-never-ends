import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import { Pairs, type DetailPair } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { StaffMember } from "../../util/flatFace/fromFace.ts";
import { Stars } from "../CollegeProgram/parts.tsx";

export const ageOf = (born: { year: number }, season: number) =>
	season - born.year;

export type FactRow = { label: string; value: ReactNode };

// Facts as a label column and a value column, so every value in a block starts on one line
export const FactRows = ({ rows }: { rows: FactRow[] }) => (
	<dl className="st-facts">
		{rows.map((row) => (
			<div key={row.label}>
				<dt>{row.label}</dt>
				<dd>{row.value}</dd>
			</div>
		))}
	</dl>
);

export const Eyebrow = ({ children }: { children: ReactNode }) => (
	<h2 className="st-eyebrow">{children}</h2>
);

export const ZoneTitle = ({ children }: { children: ReactNode }) => (
	<h3 className="st-zone-title">{children}</h3>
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
	<div className="st-person">
		<div className="st-person-face">
			<Avatar
				kind="staff"
				person={person}
				post={kind}
				colors={colors}
				abbrev={abbrev}
				logo={logo}
				season={season}
			/>
		</div>
		<div>
			<p className="st-person-name">{name}</p>
			<div className="st-meta">
				<Pairs rows={meta} />
			</div>
			{children}
		</div>
	</div>
);

type Grade = { stars: number; rank: number };

// A hidden skill read as one to five stars with its place among the league's coaches, never as a number
export const GradeRow = ({
	label,
	grade,
	field,
}: {
	label: string;
	grade: Grade | undefined;
	field: number;
}) => (
	<>
		<dt>{label}</dt>
		<dd>
			{grade ? <Stars count={grade.stars} /> : copy.staffTerms.grades.notGraded}
		</dd>
		<dd className="st-figure">
			{grade
				? fill(copy.staffTerms.grades.rank, { rank: grade.rank, count: field })
				: null}
		</dd>
	</>
);
