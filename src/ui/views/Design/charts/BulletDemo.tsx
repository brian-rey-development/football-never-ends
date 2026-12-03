import { Table, Panel, SectionHeading, Stack, type Column } from "@fne/ui";
import { Bullet, type BulletMarker } from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { money } from "../../../components/domain/money.ts";

const T = copy.designBullet;

type PayrollRow = { team: string; payroll: number; subject?: boolean };

const PAYROLL_DOMAIN = [0, 320000] as const;
const FLOOR = 204000;
const CAP = 255000;
const TAX = 281000;
const MARKERS: BulletMarker[] = [
	{ value: FLOOR, label: T.markers.floor },
	{ value: CAP, label: T.markers.cap },
	{ value: TAX, label: T.markers.tax },
];
const PAYROLL_BANDS = [FLOOR, CAP, TAX];

const PAYROLLS: PayrollRow[] = [
	{ team: "Atlanta", payroll: 241300, subject: true },
	{ team: "Baltimore", payroll: 198600 },
	{ team: "Buffalo", payroll: 252800 },
	{ team: "Chicago", payroll: 266400 },
	{ team: "Dallas", payroll: 289700 },
	{ team: "Denver", payroll: 221900 },
	{ team: "Green Bay", payroll: 247100 },
	{ team: "Kansas City", payroll: 258200 },
];

const payrollTone = (payroll: number) => {
	if (payroll > CAP) {
		return "worse";
	}
	return payroll < FLOOR ? "grey" : "accent";
};

const PAYROLL_COLUMNS: Column<PayrollRow>[] = [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (r) => r.team,
	},
	{
		key: "bar",
		label: T.payroll.bar,
		align: "left",
		cell: (r) => (
			<Bullet
				value={r.payroll}
				domain={PAYROLL_DOMAIN}
				bands={PAYROLL_BANDS}
				markers={MARKERS}
				tone={payrollTone(r.payroll)}
				label={fill(T.payroll.ofTeam, { team: r.team })}
				format={money}
			/>
		),
	},
	{ key: "payroll", label: T.payroll.column, cell: (r) => money(r.payroll) },
	{
		key: "room",
		label: T.payroll.underCap,
		cell: (r) => money(CAP - r.payroll),
	},
];

type NeedRow = { pos: string; count: number; starters: number; target: number };

const NEEDS: NeedRow[] = [
	{ pos: "QB", count: 3, starters: 1, target: 3 },
	{ pos: "RB", count: 4, starters: 1, target: 4 },
	{ pos: "WR", count: 5, starters: 3, target: 6 },
	{ pos: "TE", count: 2, starters: 1, target: 3 },
	{ pos: "OL", count: 7, starters: 5, target: 8 },
	{ pos: "DL", count: 6, starters: 4, target: 7 },
	{ pos: "LB", count: 3, starters: 3, target: 5 },
	{ pos: "CB", count: 3, starters: 3, target: 5 },
	{ pos: "S", count: 2, starters: 2, target: 4 },
];

const NEED_DOMAIN = [0, 9] as const;

const NEED_COLUMNS: Column<NeedRow>[] = [
	{
		key: "pos",
		label: copy.terms.position.label,
		align: "left",
		cell: (r) => r.pos,
	},
	{
		key: "bar",
		label: T.need.bar,
		align: "left",
		cell: (r) => (
			<Bullet
				value={r.count}
				domain={NEED_DOMAIN}
				bands={[r.starters]}
				target={r.target}
				targetLabel={T.target}
				tone={r.count < r.target ? "worse" : "accent"}
				label={fill(T.need.onRosterOf, { pos: r.pos })}
			/>
		),
	},
	{ key: "count", label: T.need.onRoster, cell: (r) => r.count },
	{
		key: "starters",
		label: copy.terms.starters.label,
		cell: (r) => r.starters,
	},
	{ key: "target", label: T.target, cell: (r) => r.target },
];

const TRACK_WIDTH = 420;

export const BulletDemo = () => (
	<>
		<Panel title={T.payroll.title} meta={T.payroll.meta} span={12}>
			<Stack gap="md">
				<div style={{ maxWidth: TRACK_WIDTH }}>
					<Bullet
						value={241300}
						domain={PAYROLL_DOMAIN}
						bands={PAYROLL_BANDS}
						markers={MARKERS}
						showMarkerLabels
						label={fill(T.payroll.ofTeam, { team: "Atlanta" })}
						format={money}
					/>
				</div>
				<SectionHeading>{T.payroll.everyTeam}</SectionHeading>
				<Table
					columns={PAYROLL_COLUMNS}
					rows={PAYROLLS}
					rowKey={(r) => r.team}
					isSubject={(r) => r.subject === true}
					dense
				/>
			</Stack>
		</Panel>
		<Panel title={T.need.title} meta={T.need.meta} span={12}>
			<Table columns={NEED_COLUMNS} rows={NEEDS} rowKey={(r) => r.pos} dense />
		</Panel>
	</>
);
