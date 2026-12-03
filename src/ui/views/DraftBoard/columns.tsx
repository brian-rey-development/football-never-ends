import { type Range } from "@fne/kernel";
import { createContext, use, type ReactNode } from "react";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import { isEvaluated, rangeLabel } from "@fne/football";
import { RoleCell } from "../../components/ScoutedRange.tsx";
import { StateMark, Tip, Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import { rangeTitle } from "../../util/gradeText.ts";
import type { RankedColumn } from "../FreeAgents/MarketTable.tsx";

export type ProspectColumn = RankedColumn<BoardProspect>;

const COLUMNS = copy.draftBoard.columns;
const SUB_SEPARATOR = " · ";

// A starter's ovr by position, so an estimate reads as the role it would fill, as on Prospects
export const ReferencesContext = createContext<
	Record<string, number | undefined>
>({});

// Opens the prospect drawer, so a name on the board or in the pool is looked at without leaving the room
export const InspectContext = createContext<(pid: number) => void>(() => {});

export const ProspectCell = ({
	p,
	detail,
}: {
	p: BoardProspect;
	detail?: ReactNode;
}) => {
	const inspect = use(InspectContext);
	return (
		<>
			<button type="button" className="dr-name" onClick={() => inspect(p.pid)}>
				{p.name}
			</button>
			{p.watch ? (
				<StateMark icon="starFilled" label={copy.market.marks.watching} />
			) : null}
			<Text tone="sub">
				{[p.pos, p.college].filter(Boolean).join(SUB_SEPARATOR)}
			</Text>
			{detail}
		</>
	);
};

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
