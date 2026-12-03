import useTitleBar from "../../hooks/useTitleBar.tsx";
import { TeamCell } from "../../components/Cells.tsx";
import { levelToAmount } from "../../../common/budgetLevels.ts";
import { navigateLeague } from "../../util/links.ts";
import {
	Button,
	Table,
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	TREND_CLASS,
	useColumnSort,
	type Column,
	type SortValue,
} from "@fne/ui";
import { Bullet, type BulletMarker } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { capDomain, capMarkers } from "../TeamFinances/capLines.ts";
import {
	EXPENSES,
	capSpace,
	money,
	summaryItems,
	teamName,
	type CapRules,
	type FinanceTeam,
	type FinancesView,
} from "./model.ts";

type Ctx = {
	view: FinancesView;
	markers: BulletMarker[];
	payrollDomain: readonly [number, number];
	rules: CapRules;
	current: boolean;
	budget: boolean;
	userTid: number;
};

const goTo = (season: number) => navigateLeague(["league_finances", season]);

const signedMoney = (amount: number) => (
	<span className={TREND_CLASS[amount < 0 ? "worse" : "neutral"]}>
		{money(amount)}
	</span>
);

const col = (
	key: string,
	label: string,
	cell: Column<FinanceTeam>["cell"],
	sortValue: (t: FinanceTeam) => SortValue,
	tip?: string,
): Column<FinanceTeam> => ({ key, label, cell, tip, sortValue });

const rosterColumns = (ctx: Ctx): Column<FinanceTeam>[] =>
	ctx.current
		? [
				...(ctx.rules.salaryCapType === "none"
					? []
					: [
							col(
								"capSpace",
								copy.terms.capSpace.label,
								(t) => signedMoney(capSpace(t, ctx.rules)),
								(t) => capSpace(t, ctx.rules),
							),
						]),
				col(
					"rosterSpots",
					copy.leagueFinances.columns.openSpots,
					(t) => t.rosterSpots,
					(t) => t.rosterSpots,
				),
				{
					...col(
						"strategy",
						copy.leagueFinances.columns.strategy,
						(t) => helpers.upperCaseFirstLetter(t.strategy),
						(t) => t.strategy,
					),
					ascendingFirst: true,
				},
			]
		: [];

const moneyColumns = (ctx: Ctx): Column<FinanceTeam>[] =>
	ctx.budget
		? [
				col(
					"revenue",
					copy.terms.revenue.label,
					(t) => money(t.seasonAttrs.revenue),
					(t) => t.seasonAttrs.revenue,
				),
				col(
					"profit",
					copy.teamFinances.history.profit,
					(t) => signedMoney(t.seasonAttrs.profit),
					(t) => t.seasonAttrs.profit,
				),
				col(
					"cash",
					copy.teamFinances.history.cash,
					(t) => signedMoney(t.seasonAttrs.cash),
					(t) => t.seasonAttrs.cash,
				),
			]
		: [];

const marketColumns = (ctx: Ctx): Column<FinanceTeam>[] => [
	col(
		"pop",
		copy.leagueFinances.columns.market.label,
		(t) => `${t.seasonAttrs.pop.toFixed(1)}M`,
		(t) => t.seasonAttrs.pop,
		copy.leagueFinances.columns.market.tip,
	),
	col(
		"att",
		copy.leagueFinances.columns.attendance,
		(t) => helpers.numberWithCommas(Math.round(t.seasonAttrs.att)),
		(t) => t.seasonAttrs.att,
	),
	...(ctx.budget && ctx.current
		? [
				col(
					"ticketPrice",
					copy.leagueFinances.columns.ticket,
					(t) => helpers.formatCurrency(t.budget.ticketPrice, ""),
					(t) => t.budget.ticketPrice,
				),
			]
		: []),
];

// Budget amounts are in thousands and this page shows millions
const THOUSANDS_PER_MILLION = 1000;

// A season with no games yet has no spending to average
const expenseAmount = (level: number, ctx: Ctx) =>
	level > 0
		? money(levelToAmount(level, ctx.rules.salaryCap) / THOUSANDS_PER_MILLION)
		: "–";

const expenseColumns = (ctx: Ctx): Column<FinanceTeam>[] =>
	ctx.budget
		? EXPENSES.map(({ key, label }) =>
				col(
					key,
					label,
					(t) => expenseAmount(t.seasonAttrs.expenseLevels[key], ctx),
					(t) => t.seasonAttrs.expenseLevels[key],
				),
			)
		: [];

const tradeColumn = (ctx: Ctx): Column<FinanceTeam> => ({
	key: "trade",
	label: "",
	cell: (t) =>
		t.tid === ctx.userTid ? null : (
			<Button
				onClick={() => void toWorker("actions", "tradeFor", { tid: t.tid })}
			>
				{copy.leagueFinances.columns.trade}
			</Button>
		),
});

const PAYROLL_BAR_LABEL = copy.leagueFinances.columns.payrollBar;

// The header names only the lines the league has, so a hard cap league never reads "tax"
const payrollBarLabel = (markers: Ctx["markers"]) => {
	const has = (label: string) => markers.some((m) => m.label === label);
	if (has(copy.teamFinances.capLine.tax)) {
		return PAYROLL_BAR_LABEL.withTax;
	}
	return has(copy.teamFinances.capLine.cap)
		? PAYROLL_BAR_LABEL.withCap
		: PAYROLL_BAR_LABEL.floorOnly;
};

const payrollBarColumn = (ctx: Ctx): Column<FinanceTeam>[] =>
	ctx.current
		? [
				{
					key: "payrollBar",
					label: payrollBarLabel(ctx.markers),
					align: "left",
					sortValue: (t) => t.seasonAttrs.payrollOrSalaryPaid,
					cell: (t) => (
						<Bullet
							value={t.seasonAttrs.payrollOrSalaryPaid}
							domain={ctx.payrollDomain}
							bands={ctx.markers.map((m) => m.value)}
							markers={ctx.markers}
							tone={t.tid === ctx.userTid ? "accent" : "grey"}
							label={fill(copy.leagueFinances.payrollLabel, {
								team: teamName(t),
							})}
							format={money}
						/>
					),
				},
			]
		: [];

const columns = (ctx: Ctx): Column<FinanceTeam>[] => [
	{
		...col(
			"team",
			copy.terms.team.label,
			(t) => (
				<TeamCell
					tid={t.tid}
					name={{ text: teamName(t) }}
					route="team_finances"
				/>
			),
			(t) => teamName(t),
		),
		align: "left",
		ascendingFirst: true,
	},
	col(
		"payroll",
		copy.leagueFinances.columns.payroll.label,
		(t) => money(t.seasonAttrs.payrollOrSalaryPaid),
		(t) => t.seasonAttrs.payrollOrSalaryPaid,
		copy.leagueFinances.columns.payroll.tip,
	),
	...payrollBarColumn(ctx),
	...rosterColumns(ctx),
	...moneyColumns(ctx),
	...marketColumns(ctx),
	...expenseColumns(ctx),
	tradeColumn(ctx),
];

const useCtx = (view: FinancesView): Ctx => {
	const local = useLocal([
		"budget",
		"luxuryPayroll",
		"luxuryTax",
		"minPayroll",
		"salaryCap",
		"salaryCapType",
		"season",
		"userTid",
		"teamInfoCache",
	]);
	const markers = capMarkers(local);
	const payrolls = view.teams.map((t) => t.seasonAttrs.payrollOrSalaryPaid);
	return {
		view,
		markers,
		payrollDomain: capDomain(payrolls, markers),
		rules: local,
		current: view.season === local.season,
		budget: local.budget,
		userTid: local.userTid,
	};
};

// Every team's money side by side, payroll and cap room first because those decide who can still sign or trade
const LeagueFinances = (view: FinancesView) => {
	useTitleBar({
		title: copy.leagueFinances.pageTitle,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "leagueFinances",
		},
	});
	const ctx = useCtx(view);
	const cols = columns(ctx);
	const { sort, rows } = useColumnSort(view.teams, cols, {
		key: ctx.budget ? "profit" : "payroll",
		dir: "desc",
	});
	return (
		<Page>
			<EntityHeader
				context={fill(copy.leagueFinances.context, { season: view.season })}
				title={copy.leagueFinances.pageTitle}
				actions={<SeasonSelect value={view.season} onChange={(s) => goTo(s)} />}
				summary={
					<StatGrid
						items={summaryItems(view.teams, ctx.userTid, ctx.rules)}
						size="sm"
					/>
				}
			/>
			<Panel title={copy.terms.teams.label} flush>
				<Table
					columns={cols}
					rows={rows}
					rowKey={(t) => t.tid}
					isSubject={(t) => t.tid === ctx.userTid}
					sort={sort}
					dense
				/>
			</Panel>
		</Page>
	);
};

export default LeagueFinances;
