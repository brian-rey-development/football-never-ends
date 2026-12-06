import { catchAction } from "../../util/runAction.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	EntityHeader,
	Grid,
	GridColumn,
	Page,
	Panel,
	StatGrid,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import { Bullet } from "@fne/ui";
import {
	NegotiationModal,
	useNegotiationModal,
} from "../../components/NegotiationModal.tsx";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { teamAccentVars } from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { resigningActions } from "../FreeAgents/actions.ts";
import {
	actionsColumn,
	contractColumns,
	moodColumn,
	playerColumns,
	salaryColumn,
	type MarketColumn,
} from "../FreeAgents/columns.tsx";
import { useMarketTable } from "../FreeAgents/MarketTable.tsx";
import { ALL_POSITIONS, type CapRules } from "../FreeAgents/model.ts";
import { Positions } from "../FreeAgents/Positions.tsx";
import { useNegotiationListState } from "./useNegotiationListState.ts";
import { showReleaseUndo } from "./showReleaseUndo.ts";
import { isOverHardCap, toSignRequest, totalAsk, willingOf } from "./model.ts";
import {
	money,
	moneyMillions,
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

const SignRookies = ({ signing }: { signing: Signing }) => (
	<Button
		disabled={isOverHardCap(signing.rookies, signing.rules.space, signing.hard)}
		reason={copy.negotiationList.unavailable.overHardCap}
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

const SignWilling = ({ signing }: { signing: Signing }) => {
	const { willing, rules, hard, verbs } = signing;
	const over = isOverHardCap(willing, rules.space, hard);
	return (
		<Button
			variant="primary"
			disabled={willing.length === 0 || over}
			reason={
				willing.length === 0
					? copy.negotiationList.unavailable.noneWilling
					: copy.negotiationList.unavailable.overHardCap
			}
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
	const space = props.capSpace * THOUSANDS_PER_MILLION;
	const hard = salaryCapType === "hard";
	const short = isOverHardCap(
		willingOf(props.footballMarket.players),
		space,
		hard,
	);
	return [
		...(salaryCapType === "soft" ? [copy.negotiationList.details.softCap] : []),
		...(short ? [copy.negotiationList.details.short] : []),
	];
};

const BAR_HEADROOM = 1.1;

const AskBar = ({ ask, space }: { ask: number; space: number }) => (
	<Bullet
		value={ask}
		domain={[0, Math.max(ask, space) * BAR_HEADROOM]}
		target={space}
		targetLabel={copy.terms.capSpace.label}
		tone={ask > space ? "worse" : "accent"}
		label={copy.negotiationList.tiles.askBar}
		format={money}
	/>
);

const summaryItems = (props: Props, capped: boolean): StatItem[] => {
	const willing = willingOf(props.footballMarket.players);
	const ask = totalAsk(willing);
	return [
		{
			label: copy.terms.capSpace.label,
			value: moneyMillions(props.capSpace),
			note: fill(copy.market.tiles.payroll, {
				amount: moneyMillions(props.payroll),
			}),
		},
		{
			label: copy.market.tiles.openSpots,
			value: String(props.numRosterSpots),
		},
		{
			label: copy.negotiationList.tiles.signingAll,
			value: money(ask),
			bar:
				capped && ask > 0 ? (
					<AskBar ask={ask} space={props.capSpace * THOUSANDS_PER_MILLION} />
				) : undefined,
			note: fill(copy.negotiationList.tiles.willing, {
				willing: willing.length,
				total: props.footballMarket.players.length,
			}),
		},
	];
};

const useSignAll = (props: Props) => {
	const { spectator } = useLocal(["spectator"]);
	return spectator || props.footballMarket.players.length === 0 ? undefined : (
		<SignAllButtons props={props} />
	);
};

const Header = ({ props }: { props: Props }) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const rookiesNeedSigning = useRookiesNeedSigning(props);
	const details = useDetails(props);
	const actions = useSignAll(props);
	const { salaryCapType } = useLocal(["salaryCapType"]);
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(teamInfoCache[userTid])} size="xl" />}
			context={copy.negotiationList.context}
			title={
				rookiesNeedSigning
					? copy.negotiationList.rookieTitle
					: copy.negotiationList.pageTitle
			}
			details={details}
			actions={actions}
			summary={
				<StatGrid
					items={summaryItems(props, salaryCapType !== "none")}
					size="sm"
				/>
			}
		/>
	);
};

type Negotiate = (pid: number) => Promise<void>;

const useActionColumns = (props: Props, negotiate: Negotiate) => {
	const { gameSimInProgress, season, spectator } = useLocal([
		"gameSimInProgress",
		"season",
		"spectator",
	]);
	const rules = useCapRules(props);
	if (spectator) {
		return [];
	}
	const env = { rules, busy: gameSimInProgress, season, negotiate };
	return [actionsColumn(resigningActions(env, release))];
};

const useColumns = (props: Props, negotiate: Negotiate): MarketColumn[] => {
	const references = Object.fromEntries(
		props.footballMarket.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);
	return [
		...playerColumns(references),
		moodColumn,
		LAST_SALARY,
		...contractColumns(copy.market.columns.asking.label),
		...useActionColumns(props, negotiate),
	];
};

type PanelProps = { props: Props; pos: string; negotiate: Negotiate };

const ContractsPanel = ({ props, pos, negotiate }: PanelProps) => {
	const { table } = useMarketTable({
		players: props.footballMarket.players.filter(
			(p) => pos === ALL_POSITIONS || p.pos === pos,
		),
		columns: useColumns(props, negotiate),
		empty:
			pos === ALL_POSITIONS
				? copy.negotiationList.empty.all
				: copy.negotiationList.empty.position,
		resetKey: pos,
	});
	return (
		<Panel title={copy.market.panels.expiringContracts} flush>
			{table}
		</Panel>
	);
};

type DeskProps = PanelProps & { setPos: (pos: string) => void };

const Desk = ({ props, pos, setPos, negotiate }: DeskProps) => (
	<Grid>
		<GridColumn span={9}>
			<ContractsPanel props={props} pos={pos} negotiate={negotiate} />
		</GridColumn>
		<GridColumn span={3} sticky>
			<Positions
				slots={props.footballMarket.positions}
				active={pos}
				onSelect={(next) => setPos(next === pos ? ALL_POSITIONS : next)}
			/>
		</GridColumn>
	</Grid>
);

// The re-signing desk: every expiring contract with what he asks, whether he will stay, and what keeping everyone costs against the cap
const NegotiationList = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const { pos, setPos } = useNegotiationListState();
	const modal = useNegotiationModal();
	const colors = teamInfoCache[userTid]?.colors ?? [];
	return (
		<Page accent={teamAccentVars(colors)}>
			<Header props={props} />
			<Desk
				props={props}
				pos={pos}
				setPos={setPos}
				negotiate={modal.negotiate}
			/>
			<NegotiationModal {...modal.props} />
		</Page>
	);
};

export default NegotiationList;
