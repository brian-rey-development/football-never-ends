import { useState } from "react";
import type { View } from "@fne/contract";
import {
	EntityHeader,
	Grid,
	GridColumn,
	Page,
	StatGrid,
	Tabs,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { Budget } from "./Budget.tsx";
import { CapBullet } from "./CapBullet.tsx";
import { History } from "./History.tsx";
import { Salaries } from "./Salaries.tsx";
import {
	money,
	moneyMillions,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";

type Props = View<"teamFinances">;

type Tab = "salaries" | "budget" | "history";

const PCT = 100;

const useCapTip = () => {
	const { salaryCapType, minContract } = useLocal([
		"salaryCapType",
		"minContract",
	]);
	const min = money(minContract);
	return fill(
		salaryCapType === "hard"
			? copy.teamFinances.cap.hardTip
			: copy.teamFinances.cap.softTip,
		{ min },
	);
};

const capItem = (payroll: number, salaryCap: number, tip: string): StatItem => {
	const room = salaryCap / THOUSANDS_PER_MILLION - payroll;
	return {
		label: room < 0 ? copy.teamFinances.cap.over : copy.terms.capSpace.label,
		tip,
		value: (
			<span className={room < 0 ? "ds-worse" : undefined}>
				{moneyMillions(Math.abs(room))}
			</span>
		),
		note: fill(copy.teamFinances.cap.note, { amount: money(salaryCap) }),
	};
};

const penaltyNote = (amount: number, text: string) =>
	amount > 0 ? <span className="ds-worse">{text}</span> : undefined;

type Rules = {
	salaryCap: number;
	salaryCapType: string;
	minPayroll: number;
	luxuryPayroll: number;
	luxuryTax: number;
};

const payrollItem = (props: Props, local: Rules): StatItem => ({
	label: copy.teamFinances.tiles.payroll,
	value: moneyMillions(props.payroll),
	note:
		local.salaryCapType === "none"
			? undefined
			: fill(copy.teamFinances.tiles.payrollShare, {
					percent: Math.round(
						(PCT * props.payroll * THOUSANDS_PER_MILLION) / local.salaryCap,
					),
				}),
});

const minPayrollItem = (props: Props, local: Rules): StatItem => ({
	...copy.terms.minimumPayroll,
	value: money(local.minPayroll),
	note: penaltyNote(
		props.minPayrollAmount,
		fill(copy.teamFinances.tiles.fine, {
			amount: moneyMillions(props.minPayrollAmount),
		}),
	),
});

const luxuryItem = (props: Props, local: Rules): StatItem => ({
	label: copy.teamFinances.tiles.luxuryLine.label,
	tip: fill(copy.teamFinances.tiles.luxuryLine.tip, {
		rate: local.luxuryTax,
	}),
	value: money(local.luxuryPayroll),
	note: penaltyNote(
		props.luxuryTaxAmount,
		fill(copy.teamFinances.tiles.tax, {
			amount: moneyMillions(props.luxuryTaxAmount),
		}),
	),
});

const usePayrollItems = (props: Props): StatItem[] => {
	const local = useLocal([
		"salaryCap",
		"salaryCapType",
		"minPayroll",
		"luxuryPayroll",
		"luxuryTax",
	]);
	const capTip = useCapTip();
	return [
		payrollItem(props, local),
		...(local.salaryCapType === "none"
			? []
			: [capItem(props.payroll, local.salaryCap, capTip)]),
		minPayrollItem(props, local),
		...(local.luxuryTax === 0 ? [] : [luxuryItem(props, local)]),
	];
};

const tabsOf = (budget: boolean) => [
	{ id: "salaries" as const, label: copy.terms.salaries.label },
	...(budget
		? [{ id: "budget" as const, label: copy.teamFinances.tabs.budget }]
		: []),
	{ id: "history" as const, label: copy.teamFinances.tabs.history },
];

const go = (slug: string, show: string) =>
	navigateLeague(["team_finances", slug, show]);

const FinanceTeamSelect = ({ props }: { props: Props }) => (
	<TeamSelect value={props.tid} onChange={(_, next) => go(next, props.show)} />
);

type HeaderProps = { props: Props; shown: Tab; setTab: (tab: Tab) => void };

const FinanceTabs = ({ shown, setTab }: Omit<HeaderProps, "props">) => {
	const { budget } = useLocal(["budget"]);
	return (
		<Tabs
			label={copy.teamFinances.tabs.label}
			items={tabsOf(budget)}
			value={shown}
			onChange={setTab}
		/>
	);
};

const FinanceHeader = ({ props, shown, setTab }: HeaderProps) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.tid];
	const summary = (
		<Grid>
			<GridColumn span={12}>
				<StatGrid size="sm" items={usePayrollItems(props)} />
			</GridColumn>
			<GridColumn span={12}>
				<CapBullet payroll={props.payroll} />
			</GridColumn>
		</Grid>
	);
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(info)} size="xl" />}
			context={info ? `${info.region} ${info.name}` : undefined}
			title={copy.teamFinances.pageTitle}
			actions={<FinanceTeamSelect props={props} />}
			summary={summary}
			tabs={<FinanceTabs shown={shown} setTab={setTab} />}
		/>
	);
};

const FinanceBody = ({ props, shown }: { props: Props; shown: Tab }) => {
	if (shown === "salaries") {
		return <Salaries {...props} />;
	}
	if (shown === "budget") {
		return <Budget key={props.tid} {...props} />;
	}
	return (
		<History
			barData={props.barData}
			show={props.show}
			onShow={(show) => go(teamSlug(props.tid), show)}
		/>
	);
};

// One team's money: what its contracts commit it to against the cap, how it spends on the club, and how the books have gone
const TeamFinances = (props: Props) => {
	const { budget, teamInfoCache } = useLocal(["budget", "teamInfoCache"]);
	useTitleBar({ title: copy.teamFinances.pageTitle, hideBar: true });
	const [tab, setTab] = useState<Tab>("salaries");
	const colors = teamInfoCache[props.tid]?.colors ?? [];
	const shown = !budget && tab === "budget" ? "salaries" : tab;
	return (
		<Page accent={teamAccentVars(colors)}>
			<FinanceHeader props={props} shown={shown} setTab={setTab} />
			<FinanceBody props={props} shown={shown} />
		</Page>
	);
};

export default TeamFinances;
