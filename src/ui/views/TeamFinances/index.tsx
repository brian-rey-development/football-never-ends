import type { View } from "@fne/contract";
import {
	KeyValues,
	Metric,
	OverviewLayout,
	Panel,
	Tabs,
	TeamMark,
	Text,
	type StatItem,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { Budget } from "./Budget.tsx";
import { CapBullet } from "./CapBullet.tsx";
import { History } from "./History.tsx";
import { Commitments, Salaries } from "./Salaries.tsx";
import { useTeamFinancesState, type Tab } from "./useTeamFinancesState.ts";
import {
	money,
	moneyMillions,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";

type Props = View<"teamFinances">;

const PCT = 100;
const NEXT_SEASON = 1;

type Rules = {
	salaryCap: number;
	salaryCapType: string;
	minPayroll: number;
	luxuryPayroll: number;
	luxuryTax: number;
};

const useRules = (): Rules =>
	useLocal([
		"salaryCap",
		"salaryCapType",
		"minPayroll",
		"luxuryPayroll",
		"luxuryTax",
	]);

const useCapTip = () => {
	const { salaryCapType, minContract } = useLocal([
		"salaryCapType",
		"minContract",
	]);
	return fill(
		salaryCapType === "hard"
			? copy.teamFinances.cap.hardTip
			: copy.teamFinances.cap.softTip,
		{ min: money(minContract) },
	);
};

const spaceIn = (committed: number, rules: Rules) =>
	rules.salaryCap / THOUSANDS_PER_MILLION - committed;

const SpaceValue = ({ space }: { space: number }) => (
	<Text tone={space < 0 ? "worse" : undefined}>
		{space < 0 ? "−" : ""}
		{moneyMillions(Math.abs(space))}
	</Text>
);

const nextSeason = (props: Props) => props.salariesSeasons[NEXT_SEASON];

// The cap space the team starts the next season with, from what its contracts already commit, set against the space it has now
const ProjectedSpace = ({ props, rules }: { props: Props; rules: Rules }) => {
	const capTip = useCapTip();
	const committed = props.contractTotals[NEXT_SEASON] ?? 0;
	const now = spaceIn(props.payroll, rules);
	if (rules.salaryCapType === "none") {
		return (
			<Metric
				label={fill(copy.teamFinances.outlook.committed, {
					season: nextSeason(props) ?? "",
				})}
				value={moneyMillions(committed)}
				note={fill(copy.teamFinances.outlook.payrollNow, {
					amount: moneyMillions(props.payroll),
				})}
			/>
		);
	}
	return (
		<Metric
			label={fill(copy.teamFinances.outlook.projectedSpace, {
				season: nextSeason(props) ?? "",
			})}
			tip={capTip}
			value={<SpaceValue space={spaceIn(committed, rules)} />}
			note={fill(copy.teamFinances.outlook.spaceNow, {
				amount: `${now < 0 ? "−" : ""}${moneyMillions(Math.abs(now))}`,
			})}
		/>
	);
};

const ExpiringStarters = ({ props }: { props: Props }) => (
	<Metric
		label={copy.teamFinances.outlook.expiringStarters}
		tip={copy.teamFinances.outlook.expiringTip}
		value={props.outlook.expiringStarters}
		note={fill(copy.teamFinances.outlook.expiringNote, {
			count: props.outlook.expiring,
			amount: moneyMillions(props.outlook.expiringAmount),
		})}
	/>
);

const PotentialSavings = ({ props }: { props: Props }) => (
	<Metric
		label={copy.teamFinances.outlook.potentialSavings}
		tip={copy.teamFinances.outlook.savingsTip}
		value={moneyMillions(props.outlook.reserveSavings)}
		note={copy.teamFinances.outlook.savingsNote}
	/>
);

const PayrollNow = ({ props, rules }: { props: Props; rules: Rules }) => (
	<Metric
		label={copy.terms.payroll.label}
		value={moneyMillions(props.payroll)}
		note={
			rules.salaryCapType === "none"
				? undefined
				: fill(copy.teamFinances.tiles.payrollShare, {
						percent: Math.round(
							(PCT * props.payroll * THOUSANDS_PER_MILLION) / rules.salaryCap,
						),
					})
		}
	/>
);

const penalty = (amount: number, text: string) =>
	amount > 0 ? <Text tone="worse">{text}</Text> : undefined;

const lineItems = (props: Props, rules: Rules): StatItem[] => [
	...(rules.salaryCapType === "none"
		? []
		: [
				{
					label:
						rules.salaryCapType === "hard"
							? copy.teamFinances.cap.hard
							: copy.teamFinances.cap.soft,
					value: money(rules.salaryCap),
				},
			]),
	{
		...copy.terms.minimumPayroll,
		value: money(rules.minPayroll),
		note: penalty(
			props.minPayrollAmount,
			fill(copy.teamFinances.tiles.fine, {
				amount: moneyMillions(props.minPayrollAmount),
			}),
		),
	},
	...(rules.luxuryTax === 0
		? []
		: [
				{
					label: copy.teamFinances.tiles.luxuryLine.label,
					tip: fill(copy.teamFinances.tiles.luxuryLine.tip, {
						rate: rules.luxuryTax,
					}),
					value: money(rules.luxuryPayroll),
					note: penalty(
						props.luxuryTaxAmount,
						fill(copy.teamFinances.tiles.tax, {
							amount: moneyMillions(props.luxuryTaxAmount),
						}),
					),
				},
			]),
];

const CapLines = ({ props, rules }: { props: Props; rules: Rules }) => (
	<Panel title={copy.teamFinances.capLine.title}>
		<CapBullet payroll={props.payroll} />
		<KeyValues items={lineItems(props, rules)} />
	</Panel>
);

const tabsOf = (budget: boolean) => [
	{ id: "salaries" as const, label: copy.terms.salaries.label },
	...(budget
		? [{ id: "budget" as const, label: copy.teamFinances.tabs.budget }]
		: []),
	{ id: "history" as const, label: copy.teamFinances.tabs.history },
];

const go = (slug: string, show: string) =>
	navigateLeague(["team_finances", slug, show]);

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

// Overview: the contract outlook first, which says whether the payroll is sustainable, then the commitments behind it and the cap lines it is read against. The detailed tables come under it, a tab each
const TeamFinances = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const state = useTeamFinancesState();
	const rules = useRules();
	const info = teamInfoCache[props.tid];
	return (
		<OverviewLayout
			header={{
				title: copy.teamFinances.pageTitle,
				context: info ? `${info.region} ${info.name}` : undefined,
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				actions: (
					<TeamSelect
						value={props.tid}
						onChange={(_, next) => go(next, props.show)}
					/>
				),
				accent: teamAccentVars(info?.colors ?? []),
				tabs: (
					<Tabs
						label={copy.teamFinances.tabs.label}
						items={tabsOf(state.budget)}
						value={state.shown}
						onChange={state.setTab}
					/>
				),
			}}
			figures={[
				<ProjectedSpace key="space" props={props} rules={rules} />,
				<ExpiringStarters key="expiring" props={props} />,
				<PotentialSavings key="savings" props={props} />,
				<PayrollNow key="payroll" props={props} rules={rules} />,
			]}
			main={<Commitments {...props} />}
			side={<CapLines props={props} rules={rules} />}
		>
			<FinanceBody props={props} shown={state.shown} />
		</OverviewLayout>
	);
};

export default TeamFinances;
