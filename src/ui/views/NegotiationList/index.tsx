import { catchAction } from "../../util/runAction.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Metric,
	OverviewLayout,
	Panel,
	Text,
	teamAccentVars,
} from "@fne/ui";
import {
	NegotiationModal,
	useNegotiationModal,
} from "../../components/NegotiationModal.tsx";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { countText } from "../../../common/countText.ts";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	availability,
	sign,
	signBlock,
	type MarketActionContext,
} from "../FreeAgents/actions.ts";
import {
	contractColumns,
	moodColumn,
	playerColumns,
	salaryColumn,
	type MarketColumn,
} from "../FreeAgents/columns.tsx";
import { MarketSheet } from "../FreeAgents/MarketSheet.tsx";
import { useMarketTable, useOpenPlayer } from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS, type CapRules } from "../FreeAgents/model.ts";
import { Positions } from "../FreeAgents/Positions.tsx";
import { useNegotiationListState } from "./useNegotiationListState.ts";
import { showReleaseUndo } from "./showReleaseUndo.ts";
import { isOverHardCap, toSignRequest, totalAsk, willingOf } from "./model.ts";
import {
	money,
	moneyMillions,
	moneySigned,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";

type Props = View<"negotiationList">;

const LAST_SALARY: MarketColumn = {
	...salaryColumn,
	...copy.negotiationList.lastSalary,
};

const useRookiesNeedSigning = (props: Props) => {
	const { salaryCapType } = useLocal(["salaryCapType"]);
	return salaryCapType === "hard" || !props.draftPickAutoContract;
};

const useCapRules = (props: Props): CapRules => {
	const { minContract, salaryCapType } = useLocal([
		"minContract",
		"salaryCapType",
	]);
	return {
		space: props.capSpace * THOUSANDS_PER_MILLION,
		minContract,
		noCap: salaryCapType !== "hard",
		minimumOnly: false,
	};
};

const signAll = (players: MarketPlayer[], title: string) =>
	catchAction(async () => {
		const response = await toWorker(
			"main",
			"reSignAll",
			players.map(toSignRequest),
		);
		if (typeof response === "string") {
			showNotification({ type: "error", text: response });
		} else {
			showUndoNotification({
				actionName: "signings",
				undoKey: response,
				title,
			});
		}
	});

const release = (p: MarketPlayer) =>
	catchAction(async () => {
		const undoKey = await toWorker("main", "cancelContractNegotiation", p.pid);
		showReleaseUndo({ name: p.name, undoKey });
	});

const useSigning = (props: Props) => {
	const rules = useCapRules(props);
	const willing = willingOf(props.footballMarket.players);
	const rookiesNeedSigning = useRookiesNeedSigning(props);
	return {
		rules,
		willing,
		rookiesNeedSigning,
		rookies: willing.filter((p) => p.rookie),
		hard: !rules.noCap,
		verbs: rookiesNeedSigning
			? {
					all: copy.negotiationList.buttons.sign,
					done: copy.negotiationList.buttons.signed,
				}
			: {
					all: copy.negotiationList.buttons.resign,
					done: copy.negotiationList.buttons.resigned,
				},
	};
};

type Signing = ReturnType<typeof useSigning>;

const overHardCapReason = (signing: Signing, players: MarketPlayer[]) =>
	fill(copy.negotiationList.unavailable.overHardCap, {
		amount: money(totalAsk(willingOf(players)) - signing.rules.space),
	});

const SignRookies = ({ signing }: { signing: Signing }) => {
	const over = isOverHardCap(
		signing.rookies,
		signing.rules.space,
		signing.hard,
	);
	return (
		<Button
			{...availability(
				over
					? { text: overHardCapReason(signing, signing.rookies) }
					: undefined,
			)}
			onClick={() =>
				void signAll(
					signing.rookies,
					fill(copy.negotiationList.buttons.signedRookies, {
						rookies: countText(signing.rookies.length, "rookie"),
					}),
				)
			}
		>
			{copy.negotiationList.buttons.signRookies}
		</Button>
	);
};

const signWillingReason = (signing: Signing) => {
	const { willing, rules, hard } = signing;
	if (willing.length === 0) {
		return copy.negotiationList.unavailable.noneWilling;
	}
	return isOverHardCap(willing, rules.space, hard)
		? overHardCapReason(signing, willing)
		: undefined;
};

const SignWilling = ({ signing }: { signing: Signing }) => {
	const { willing, verbs } = signing;
	const reason = signWillingReason(signing);
	return (
		<Button
			variant="primary"
			{...availability(reason ? { text: reason } : undefined)}
			onClick={() =>
				void signAll(
					willing,
					fill(verbs.done, {
						players: countText(willing.length, "player"),
					}),
				)
			}
		>
			{verbs.all}
		</Button>
	);
};

const SignAllButtons = ({ props }: { props: Props }) => {
	const signing = useSigning(props);
	return (
		<Cluster gap="sm">
			{signing.rookiesNeedSigning && signing.rookies.length > 0 ? (
				<SignRookies signing={signing} />
			) : null}
			<SignWilling signing={signing} />
		</Cluster>
	);
};

const useDetails = (props: Props) => {
	const { salaryCapType, spectator } = useLocal(["salaryCapType", "spectator"]);
	if (spectator) {
		return [copy.negotiationList.details.spectator];
	}
	return salaryCapType === "soft" ? [copy.negotiationList.details.softCap] : [];
};

const useSignAll = (props: Props) => {
	const { spectator } = useLocal(["spectator"]);
	return spectator || props.footballMarket.players.length === 0 ? undefined : (
		<SignAllButtons props={props} />
	);
};

// Cap space now and after re-signing every willing player come first, since the desk exists to spend the cap on the right people
const useFigures = (props: Props) => {
	const { salaryCapType } = useLocal(["salaryCapType"]);
	const willing = willingOf(props.footballMarket.players);
	const ask = totalAsk(willing);
	const space = props.capSpace * THOUSANDS_PER_MILLION;
	const after = space - ask;
	const T = copy.negotiationList.figures;
	if (salaryCapType === "none") {
		return [
			<Metric key="spots" label={T.spots} value={props.numRosterSpots} />,
			<Metric
				key="willing"
				label={T.willing}
				value={fill(T.willingValue, {
					willing: willing.length,
					total: props.footballMarket.players.length,
				})}
			/>,
		];
	}
	return [
		<Metric
			key="space"
			label={copy.terms.capSpace.label}
			value={moneyMillions(props.capSpace)}
		/>,
		<Metric key="ask" label={T.ask} value={money(ask)} />,
		<Metric
			key="after"
			label={T.after}
			value={
				<Text tone={after < 0 ? "worse" : undefined}>{moneySigned(after)}</Text>
			}
		/>,
		<Metric
			key="willing"
			label={T.willing}
			value={fill(T.willingValue, {
				willing: willing.length,
				total: props.footballMarket.players.length,
			})}
		/>,
	];
};

const useColumns = (props: Props): MarketColumn[] => {
	const references = Object.fromEntries(
		props.footballMarket.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	return [
		...playerColumns(references).filter(
			(col) => col.key !== "pot" && col.key !== "production",
		),
		moodColumn,
		LAST_SALARY,
		...contractColumns(copy.market.columns.asking.label),
	];
};

const resignAction = (ctx: MarketActionContext) => (p: MarketPlayer) => (
	<Button
		variant="quiet"
		{...availability(signBlock(p, ctx))}
		onClick={() => void sign(p)}
	>
		{p.rookie ? copy.market.actions.sign : copy.market.actions.resign}
	</Button>
);

const useDesk = (props: Props, pos: string, ctx: MarketActionContext) => {
	const [open, setOpen] = useOpenPlayer();
	const { table } = useMarketTable({
		players: props.footballMarket.players.filter(
			(p) => pos === ALL_POSITIONS || p.pos === pos,
		),
		columns: useColumns(props),
		empty:
			pos === ALL_POSITIONS
				? copy.negotiationList.empty.all
				: copy.negotiationList.empty.position,
		resetKey: pos,
		name: "expiring",
		inspect: { open, onOpen: setOpen, name: (p) => p.name },
		rowActions: ctx.lock ? undefined : resignAction(ctx),
	});
	return {
		table,
		open: props.footballMarket.players.find((p) => p.pid === open),
		close: () => setOpen(undefined),
	};
};

const useActionContext = (
	props: Props,
	negotiate: (pid: number) => Promise<void>,
): MarketActionContext => {
	const { gameSimInProgress, season, spectator } = useLocal([
		"gameSimInProgress",
		"season",
		"spectator",
	]);
	return {
		rules: useCapRules(props),
		busy: gameSimInProgress,
		season,
		negotiate,
		lock: spectator ? copy.negotiationList.details.spectator : undefined,
	};
};

// The re-signing desk: what keeping everyone costs against the cap first, then every expiring contract with what he asks and whether he will stay
const NegotiationList = (props: Props) => {
	const { teamInfoCache, userTid, salaryCapType } = useLocal([
		"teamInfoCache",
		"userTid",
		"salaryCapType",
	]);
	const { pos, setPos } = useNegotiationListState();
	const modal = useNegotiationModal();
	const ctx = useActionContext(props, modal.negotiate);
	const desk = useDesk(props, pos, ctx);
	const details = useDetails(props);
	const figures = useFigures(props);
	const signAllButtons = useSignAll(props);
	const rookies = useRookiesNeedSigning(props);
	return (
		<OverviewLayout
			header={{
				title: rookies
					? copy.negotiationList.rookieTitle
					: copy.negotiationList.pageTitle,
				context: copy.negotiationList.context,
				meta: details.length > 0 ? details.join(". ") : undefined,
				accent: teamAccentVars(teamInfoCache[userTid]?.colors ?? []),
				actions: signAllButtons,
			}}
			figures={figures}
			main={
				<Panel title={copy.market.panels.expiringContracts} flush>
					{desk.table}
				</Panel>
			}
			side={
				<Positions
					compact
					slots={props.footballMarket.positions}
					active={pos}
					onSelect={(next) => setPos(next === pos ? ALL_POSITIONS : next)}
				/>
			}
		>
			<MarketSheet
				player={desk.open}
				positions={props.footballMarket.positions}
				cap={{
					space: ctx.rules.space,
					noCap: salaryCapType === "none",
					spots: props.numRosterSpots,
				}}
				mode="resign"
				ctx={ctx}
				release={release}
				onClose={desk.close}
			/>
			<NegotiationModal {...modal.props} />
		</OverviewLayout>
	);
};

export default NegotiationList;
