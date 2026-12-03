import { median } from "@fne/kernel";
import { useEffect, useState } from "react";
import { PHASE } from "../../../common/constants.ts";
import { MAX_LEVEL } from "@fne/football";
import { levelToAmount } from "../../../common/budgetLevels.ts";
import { getAdjustedTicketPrice } from "../../../common/getAdjustedTicketPrice.ts";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Table,
	DotStrip,
	Grid,
	GridColumn,
	Key,
	KeyItem,
	NumberField,
	Panel,
	SectionHeading,
	Stack,
	StatGrid,
	type Column,
	type StatItem,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	BUDGET_KEYS,
	BUDGET_LABEL,
	EFFECTS,
	formatTicketPrice,
	ticketRank,
	type BudgetKey,
	type EffectLine,
} from "./effects.ts";
import {
	levelOf,
	millionsOf,
	useBudgetForm,
	type BudgetForm,
} from "./useBudgetForm.ts";
import { money } from "../../components/domain/money.ts";

type Props = Pick<
	View<"teamFinances">,
	"t" | "tid" | "autoTicketPrice" | "otherTeamTicketPrices"
>;

type Edit = {
	form: BudgetForm;
	set: <Key extends keyof BudgetForm>(key: Key, value: BudgetForm[Key]) => void;
	locked: boolean;
};

const TONE_CLASS = { better: "ds-better", worse: "ds-worse" } as const;

const Effects = ({ lines }: { lines: EffectLine[] }) => (
	<>
		{lines.map((line) => (
			<div key={line.text}>
				<span className={line.tone ? TONE_CLASS[line.tone] : undefined}>
					{line.value}
				</span>{" "}
				{line.text}
			</div>
		))}
	</>
);

type CellProps = { budgetKey: BudgetKey; edit: Edit };

// Spending moves in half-million steps, a round figure for an owner's budget line
const STEP_MILLIONS = 0.5;
const CENTS = 2;

const millionsAt = (level: number, salaryCap: number) =>
	Number(millionsOf(level, salaryCap));

const AmountCell = ({ budgetKey, edit }: CellProps) => {
	const { challengeNoRatings, salaryCap } = useLocal([
		"challengeNoRatings",
		"salaryCap",
	]);
	const noRatings = budgetKey === "scouting" && challengeNoRatings;
	return (
		<NumberField
			label={fill(copy.teamFinances.budget.amountLabel, {
				label: BUDGET_LABEL[budgetKey],
			})}
			value={edit.form[budgetKey]}
			onChange={(value) => edit.set(budgetKey, value)}
			min={millionsAt(1, salaryCap)}
			max={millionsAt(MAX_LEVEL, salaryCap)}
			step={STEP_MILLIONS}
			decimals={CENTS}
			prefix="$"
			suffix="M"
			disabled={edit.locked || noRatings}
		/>
	);
};

const AverageCell = ({ level }: { level: number }) => {
	const { salaryCap } = useLocal(["salaryCap"]);
	return money(levelToAmount(level, salaryCap));
};

const useGodScouting = (budgetKey: BudgetKey) => {
	const { godMode } = useLocal(["godMode"]);
	return budgetKey === "scouting" && godMode;
};

const NowCell = ({
	budgetKey,
	props,
}: {
	budgetKey: BudgetKey;
	props: Props;
}) =>
	useGodScouting(budgetKey) ? (
		<Text tone="muted">{copy.teamFinances.budget.noneInGodMode}</Text>
	) : (
		<Effects
			lines={EFFECTS[budgetKey](props.t.expenseLevelsLastThree[budgetKey])}
		/>
	);

const LaterCell = ({
	budgetKey,
	props,
	edit,
}: CellProps & { props: Props }) => {
	const godScouting = useGodScouting(budgetKey);
	const { salaryCap } = useLocal(["salaryCap"]);
	const level = levelOf(edit.form[budgetKey], salaryCap);
	const last = props.t.expenseLevelsLastThree[budgetKey];
	const same =
		levelToAmount(level, salaryCap) === levelToAmount(last, salaryCap);
	return godScouting || same ? (
		<Text tone="muted">{copy.teamFinances.budget.same}</Text>
	) : (
		<Effects lines={EFFECTS[budgetKey](level)} />
	);
};

const expenseColumns = (props: Props, edit: Edit): Column<BudgetKey>[] => [
	{
		key: "expense",
		label: copy.teamFinances.budget.columns.expense,
		align: "left",
		cell: (key) => BUDGET_LABEL[key],
	},
	{
		key: "amount",
		label: copy.teamFinances.budget.columns.amount,
		cell: (key) => <AmountCell budgetKey={key} edit={edit} />,
	},
	{
		key: "avg",
		...copy.teamFinances.budget.columns.average,
		cell: (key) => <AverageCell level={props.t.expenseLevelsLastThree[key]} />,
	},
	{
		key: "now",
		label: copy.teamFinances.budget.columns.now,
		align: "left",
		cell: (key) => <NowCell budgetKey={key} props={props} />,
	},
	{
		key: "later",
		label: copy.teamFinances.budget.columns.later,
		align: "left",
		cell: (key) => <LaterCell budgetKey={key} props={props} edit={edit} />,
	},
];

const useProjectedAttendance = (tid: number, price: number) => {
	const [attendance, setAttendance] = useState<number>();
	useEffect(() => {
		let mounted = true;
		const load = async () => {
			const value = await toWorker("main", "getProjectedAttendance", {
				tid,
				ticketPrice: price,
			});
			if (mounted) {
				setAttendance(value);
			}
		};
		void load();
		return () => {
			mounted = false;
		};
	}, [tid, price]);
	return attendance;
};

const playoffItem = (price: number): StatItem => ({
	label: copy.teamFinances.budget.tickets.playoffPrice,
	value: helpers.formatCurrency(getAdjustedTicketPrice(price, true)),
});

const ticketItems = (
	props: Props,
	price: number,
	attendance: number | undefined,
	playoffs: boolean,
): StatItem[] => [
	{
		...copy.teamFinances.budget.tickets.rank,
		value: helpers.ordinal(ticketRank(price, props.otherTeamTicketPrices)),
	},
	{
		label: copy.teamFinances.budget.tickets.attendance,
		value:
			attendance === undefined ? "–" : helpers.numberWithCommas(attendance),
	},
	...(playoffs ? [playoffItem(price)] : []),
];

type CheckProps = {
	label: string;
	checked: boolean;
	disabled: boolean;
	onChange: (checked: boolean) => void;
};

const Check = ({ label, checked, disabled, onChange }: CheckProps) => (
	<label className="ds-check">
		<input
			type="checkbox"
			checked={checked}
			disabled={disabled}
			onChange={(e) => onChange(e.target.checked)}
		/>
		{label}
	</label>
);

const ticketPriceOf = (props: Props, form: BudgetForm) =>
	form.autoTicketPrice
		? props.autoTicketPrice
		: helpers.localeParseFloat(form.ticketPrice);

const PriceField = ({ props, edit }: { props: Props; edit: Edit }) => {
	const { form, set, locked } = edit;
	return (
		<NumberField
			label={copy.teamFinances.budget.tickets.priceField}
			prefix="$"
			decimals={2}
			min={0}
			max={Number.MAX_SAFE_INTEGER}
			value={
				form.autoTicketPrice
					? formatTicketPrice(props.autoTicketPrice)
					: form.ticketPrice
			}
			onChange={(value) => set("ticketPrice", value)}
			disabled={locked || form.autoTicketPrice}
		/>
	);
};

const TicketChecks = ({ edit: { form, set, locked } }: { edit: Edit }) => (
	<Cluster gap="md">
		<Check
			label={copy.teamFinances.budget.tickets.auto}
			checked={form.autoTicketPrice}
			disabled={locked}
			onChange={(checked) => set("autoTicketPrice", checked)}
		/>
		<Check
			label={copy.teamFinances.budget.tickets.inflation}
			checked={form.adjustForInflation || form.autoTicketPrice}
			disabled={locked || form.autoTicketPrice}
			onChange={(checked) => set("adjustForInflation", checked)}
		/>
	</Cluster>
);

const Tickets = ({ props, edit }: { props: Props; edit: Edit }) => {
	const { phase } = useLocal(["phase"]);
	const price = ticketPriceOf(props, edit.form);
	const attendance = useProjectedAttendance(props.tid, price);
	const items = ticketItems(props, price, attendance, phase === PHASE.PLAYOFFS);
	return (
		<Panel title={copy.teamFinances.budget.tickets.title}>
			<SectionHeading>{copy.teamFinances.budget.tickets.price}</SectionHeading>
			<PriceField props={props} edit={edit} />
			<StatGrid size="sm" items={items} />
			<LeagueTickets props={props} price={price} />
			<TicketChecks edit={edit} />
			<Text tone="muted" as="p">
				{copy.teamFinances.budget.tickets.note}
			</Text>
		</Panel>
	);
};

const LeagueTickets = ({ props, price }: { props: Props; price: number }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const prices = props.otherTeamTicketPrices;
	if (prices.length === 0) {
		return null;
	}
	const copyLeague = copy.teamFinances.budget.tickets.league;
	const team = teamInfoCache[props.tid]?.region ?? copyLeague.thisTeam;
	return (
		<Stack gap="sm">
			<SectionHeading>{copyLeague.title}</SectionHeading>
			<DotStrip
				values={prices}
				subject={price}
				median={median(prices)}
				label={copyLeague.label}
			/>
			<Cluster spread>
				<span>
					{copyLeague.lowest}{" "}
					{helpers.formatCurrency(Math.min(price, ...prices))}
				</span>
				<span>
					{copyLeague.highest}{" "}
					{helpers.formatCurrency(Math.max(price, ...prices))}
				</span>
			</Cluster>
			<Key>
				<KeyItem kind="dot" color="var(--ink-4)">
					{copyLeague.others}
				</KeyItem>
				<KeyItem kind="dot" color="var(--accent)">
					{team}
				</KeyItem>
				<KeyItem kind="tick">{copyLeague.median}</KeyItem>
			</Key>
		</Stack>
	);
};

const SaveButton = ({
	budget,
	simming,
}: {
	budget: ReturnType<typeof useBudgetForm>;
	simming: boolean;
}) => (
	<Button
		variant="primary"
		title={simming ? copy.teamFinances.budget.stopSim : undefined}
		disabled={simming || budget.saving || !budget.dirty}
		onClick={() => void budget.save()}
	>
		{budget.dirty
			? copy.teamFinances.budget.save
			: copy.teamFinances.budget.saved}
	</Button>
);

const useBudgetEdit = (props: Props) => {
	const { gameSimInProgress, spectator, userTid } = useLocal([
		"gameSimInProgress",
		"spectator",
		"userTid",
	]);
	const editable = props.tid === userTid && !spectator;
	const budget = useBudgetForm(props.t);
	const locked = !editable || gameSimInProgress;
	const edit: Edit = { form: budget.form, set: budget.set, locked };
	return { budget, edit, editable, simming: gameSimInProgress };
};

const ExpensePanel = ({
	props,
	session,
}: {
	props: Props;
	session: ReturnType<typeof useBudgetEdit>;
}) => {
	const columns = expenseColumns(props, session.edit);
	const { budget, editable, simming } = session;
	const save = editable ? (
		<SaveButton budget={budget} simming={simming} />
	) : undefined;
	return (
		<Panel title={copy.teamFinances.budget.expensePanel} flush actions={save}>
			<Table columns={columns} rows={BUDGET_KEYS} rowKey={(key) => key} />
		</Panel>
	);
};

// Spending levels and ticket pricing, with what each setting does now and once it has run for three seasons
export const Budget = (props: Props) => {
	const session = useBudgetEdit(props);
	return (
		<Grid>
			<GridColumn span={8}>
				<ExpensePanel props={props} session={session} />
			</GridColumn>
			<GridColumn span={4}>
				<Tickets props={props} edit={session.edit} />
			</GridColumn>
		</Grid>
	);
};
