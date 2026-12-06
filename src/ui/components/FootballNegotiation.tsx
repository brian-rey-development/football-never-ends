import { MOOD_TRAITS } from "../../common/constants.ts";
import type { NegotiationEstimate } from "../../common/footballMarket.ts";
import { rangeLabel } from "@fne/football";
import type { WorkerApi } from "@fne/contract";
import { copy, fill } from "../copy.ts";
import { helpers } from "../util/helpers.ts";
import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";
import { whenBlocked } from "../util/whenBlocked.ts";
import {
	Button,
	Table,
	StatGrid,
	type Column,
	type StatItem,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { showSignUndo } from "./NegotiateButtons.tsx";
import { money } from "./domain/money.ts";

type NegotiationProps = Exclude<
	Awaited<ReturnType<WorkerApi["main"]["getNegotiationProps"]>>,
	string
>;

type ContractOption = NegotiationProps["contractOptions"][number];

const THOUSANDS = 1000;
const NO_MARGIN = { margin: 0 };

const sign = async (
	p: NegotiationProps["p"],
	option: ContractOption,
	onSuccess: () => void,
) => {
	const response = await toWorker("main", "acceptContractNegotiation", {
		pid: p.pid,
		amount: Math.round(option.amount * THOUSANDS),
		exp: option.exp,
	});
	if (typeof response === "string") {
		showNotification({ type: "error", text: response });
		return;
	}
	onSuccess();
	showSignUndo({ name: p.name, undoKey: response });
};

const optionColumns = (
	props: NegotiationProps,
	close: () => void,
): Column<ContractOption>[] => [
	{
		key: "amount",
		label: copy.negotiation.columns.perSeason,
		align: "left",
		cell: (option) => (
			<>
				<b>{money(option.amount * THOUSANDS)}</b>
				{option.smallestAmount ? (
					<Text tone="sub">{copy.negotiation.columns.lowestAsk}</Text>
				) : null}
			</>
		),
	},
	{
		key: "years",
		label: copy.negotiation.columns.years,
		cell: (option) => option.years,
	},
	{ key: "exp", ...copy.terms.through, cell: (option) => option.exp },
	{
		key: "sign",
		label: <VisuallyHidden>{copy.negotiation.columns.sign}</VisuallyHidden>,
		cell: (option) => (
			<Button
				{...whenBlocked(option.disabledReason)}
				onClick={() => void sign(props.p, option, close)}
			>
				{copy.negotiation.columns.sign}
			</Button>
		),
	},
];

const moodItem = (mood: NegotiationProps["p"]["mood"]["user"]): StatItem => ({
	label: copy.market.columns.mood.label,
	value: mood.willing ? copy.market.mood.willing : copy.market.mood.refuses,
	note:
		mood.traits.length > 0
			? mood.traits.map((t) => MOOD_TRAITS[t]).join(", ")
			: undefined,
});

const capText = (props: NegotiationProps) =>
	props.salaryCapType === "none"
		? fill(copy.market.tiles.payroll, {
				amount: money(props.payroll * THOUSANDS),
			})
		: fill(copy.negotiation.cap.hard, {
				space: money(props.capSpace * THOUSANDS),
				payroll: money(props.payroll * THOUSANDS),
			});

const summaryItems = (
	props: NegotiationProps,
	estimate: NegotiationEstimate,
): StatItem[] => [
	{ label: copy.terms.ability.label, value: rangeLabel(estimate.ovr) },
	{
		label: copy.terms.potential.label,
		value: estimate.pot
			? rangeLabel(estimate.pot)
			: copy.negotiation.notEvaluated,
	},
	moodItem(props.p.mood.user),
];

// The cap rule is said once, and only when it rules out an offer or lets the user go over the cap
const capRule = (props: NegotiationProps) => {
	if (props.salaryCapType === "soft" && props.resigning) {
		return copy.negotiation.cap.softResign;
	}
	if (props.contractOptions.some((option) => option.disabledReason)) {
		return copy.negotiation.cap.overCap;
	}
};

export const FootballNegotiation = ({
	props,
	estimate,
	close,
}: {
	props: NegotiationProps;
	estimate: NegotiationEstimate;
	close: () => void;
}) => {
	const rule = capRule(props);
	return (
		<div className="ds-page" style={NO_MARGIN}>
			<div>
				<p className="ds-entity-context">
					{props.resigning
						? copy.negotiation.context.resigning
						: copy.negotiation.context.freeAgent}
				</p>
				<h2 className="ds-entity-title">
					<a href={helpers.leagueUrl(["player", props.p.pid])}>
						{props.p.name}
					</a>
				</h2>
				<Text tone="muted" as="p">
					{fill(copy.negotiation.subtitle, {
						pos: estimate.pos,
						age: props.p.age,
					})}
				</Text>
			</div>
			<StatGrid items={summaryItems(props, estimate)} size="sm" />
			<Text tone="muted" as="p">
				{rule
					? fill(copy.negotiation.cap.withRule, { cap: capText(props), rule })
					: capText(props)}
			</Text>
			<Table
				dense
				columns={optionColumns(props, close)}
				rows={props.contractOptions}
				rowKey={(option) => option.years}
				isSubject={(option) => option.smallestAmount}
				empty={copy.negotiation.empty}
			/>
		</div>
	);
};
