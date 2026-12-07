import { type Range } from "@fne/kernel";
import { createContext, use, type ReactNode } from "react";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import { isEvaluated, rangeLabel } from "@fne/football";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { RowName, StateMark, Tip, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { rangeTitle } from "../../util/gradeText.ts";
import type { RankedColumn } from "../FreeAgents/MarketTable.tsx";

export type ProspectColumn = RankedColumn<BoardProspect>;

const COLUMNS = copy.draftBoard.columns;

// A starter's ovr by position, so an estimate reads as the role it would fill, as on Prospects
export const ReferencesContext = createContext<
	Record<string, number | undefined>
>({});

export const subLine = (p: Pick<BoardProspect, "pos" | "college">) =>
	p.college
		? fill(copy.draftBoard.sub, { pos: p.pos, college: p.college })
		: p.pos;

// The name leads, struck through once another team drafts him, with his position and school under it
export const ProspectCell = ({
	p,
	detail,
}: {
	p: BoardProspect;
	detail?: ReactNode;
}) => (
	<>
		<RowName>
			{p.name}
			{p.watch ? (
				<StateMark icon="starFilled" label={copy.market.marks.watching} />
			) : null}
		</RowName>
		<Text tone="sub">{subLine(p)}</Text>
		{detail}
	</>
);

const Estimate = ({
	range,
	unknownTip,
}: {
	range: Range | undefined;
	unknownTip: string;
}) =>
	range && isEvaluated(range) ? (
		<Tip tip={rangeTitle(range.lo, range.hi)}>{rangeLabel(range)}</Tip>
	) : (
		<Tip tip={unknownTip}>
			<Text tone="muted">{copy.scouting.notEvaluated}</Text>
		</Tip>
	);

export const Role = ({
	pos,
	range,
	unknownTip,
}: {
	pos: string;
	range: Range | undefined;
	unknownTip: string;
}) => {
	const starterOvr = use(ReferencesContext)[pos];
	return starterOvr === undefined ? (
		<Estimate range={range} unknownTip={unknownTip} />
	) : (
		<RoleCell range={range} starterOvr={starterOvr} unknownTip={unknownTip} />
	);
};

const collegeColumn: ProspectColumn = {
	key: "college",
	...COLUMNS.college,
	align: "left",
	cell: (p) => p.college ?? "",
};

// A drafted player no longer has a place in the public order
const consensusColumn: ProspectColumn = {
	key: "rank",
	ascendingFirst: true,
	...COLUMNS.consensus,
	cell: (p) =>
		p.drafted ? null : (
			<>
				{p.publicRank}
				<Text tone="sub">{p.round}</Text>
			</>
		),
};

export const mockColumns: ProspectColumn[] = [collegeColumn, consensusColumn];
