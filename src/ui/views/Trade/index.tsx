import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { useState } from "react";
import type { TradeTeams } from "../../../common/types/trade.ts";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	EntityHeader,
	Grid,
	Icon,
	Page,
	Select,
	TeamMark,
} from "@fne/ui";
import { TradeBlockedText } from "../../components/TradeNotAllowed.tsx";
import type { TradeBlockedReason } from "../../../common/transactionPhases.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { showNotification } from "../../util/showNotification.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { TradeGm } from "@fne/football";
import { capStateOf, type CapState } from "./cap.ts";
import { dealImpact } from "./impact.ts";
import {
	Proposal,
	type DealActions,
	type DealSide,
	type DealState,
	type ProposalProps,
	type Status,
} from "./Proposal.tsx";
import { RosterPanel } from "./Rosters.tsx";
import { TradeSheet } from "./TradeSheet.tsx";
import { useFillViewport } from "./useFillViewport.ts";
import { TradeTabs } from "./TradeTabs.tsx";
import { useBlocked } from "./useBlocked.ts";
import { useSaveItem } from "./useSavedTrade.ts";
import { sideText, teamsOf, withToggle, type Side } from "./model.ts";
import { moneyMillions } from "../../components/domain/money.ts";

type Props = View<"trade">;

const IDLE: DealState = {
	asking: false,
	message: undefined,
	accepted: false,
	canUndo: false,
};

const askAI = async (): Promise<Pick<DealState, "message" | "canUndo">> => {
	try {
		const { changed, message } = await toWorker(
			"main",
			"tradeCounterOffer",
			undefined,
		);
		return { message, canUndo: changed };
	} catch (error) {
		showNotification({
			type: "error",
			text: error instanceof Error ? error.message : String(error),
		});
		return { message: undefined, canUndo: false };
	}
};

const proposeTitle = (props: Props) =>
	fill(copy.trade.sides.traded, {
		give: sideText(props.userPids.length, props.userDpids.length),
		get: sideText(props.otherPids.length, props.otherDpids.length),
	});

type SetState = (state: DealState) => void;

const proposeDeal = async (
	props: Props,
	forceTrade: boolean,
	setState: SetState,
) => {
	const { accepted, message, undoKey } = await toWorker(
		"main",
		"proposeTrade",
		forceTrade,
	);
	setState({ ...IDLE, accepted, message: message ?? undefined });
	if (undoKey !== undefined) {
		showUndoNotification({
			actionName: "trade",
			undoKey,
			title: proposeTitle(props),
		});
	}
};

const askDeal = async (setState: SetState) => {
	setState({ ...IDLE, asking: true });
	setState({ ...IDLE, ...(await askAI()) });
};

const editActions = (
	teams: TradeTeams,
	before: TradeTeams | undefined,
	setState: SetState,
): Pick<DealActions, "toggle" | "clear" | "undo"> => ({
	toggle: (side: Side) => (key, id) => {
		setState(IDLE);
		void toWorker("main", "updateTrade", withToggle(teams, side, key, id));
	},
	clear: () => {
		setState(IDLE);
		void toWorker("main", "clearTrade", "all");
	},
	undo: () => {
		setState(IDLE);
		if (before) {
			void toWorker("main", "updateTrade", before);
		}
	},
});

const useDeal = (props: Props, forceTrade: boolean) => {
	const { userTid } = useLocal(["userTid"]);
	const [state, setState] = useState(IDLE);
	const [before, setBefore] = useState<TradeTeams | undefined>();
	const teams = teamsOf(props, userTid);
	const actions: DealActions = {
		...editActions(teams, before, setState),
		ask: async () => {
			setBefore(teams);
			await askDeal(setState);
		},
		propose: () => proposeDeal(props, forceTrade, setState),
	};
	return { state, actions };
};

type Desk = ReturnType<typeof useDesk>;

const useDesk = (props: Props) => {
	const [forceTrade, setForceTrade] = useState(false);
	const { state, actions } = useDeal(props, forceTrade);
	return { state, actions, forceTrade, setForceTrade };
};

const changeTeam = (props: Props, userTid: number, tid: number) => {
	const [user] = teamsOf(props, userTid);
	void toWorker("main", "createTrade", [
		user,
		{ tid, pids: [], pidsExcluded: [], dpids: [], dpidsExcluded: [] },
	]);
};

const GmLink = ({ gm }: { gm: TradeGm }) => (
	<span className="ds-person">
		<Avatar kind="staff" post="gm" person={gm} frame="sm" />
		<a href={helpers.leagueUrl(["gm", gm.eid])}>
			{fill(copy.trade.header.gm, {
				firstName: gm.firstName,
				lastName: gm.lastName,
			})}
		</a>
	</span>
);

const stepTeam = (props: Props, userTid: number, offset: number) => {
	const index = props.teams.findIndex((t) => t.tid === props.otherTid);
	const next = props.teams[index + offset];
	if (next) {
		changeTeam(props, userTid, next.tid);
	}
};

const StepButton = ({ props, offset }: { props: Props; offset: -1 | 1 }) => {
	const { userTid } = useLocal(["userTid"]);
	const index = props.teams.findIndex((t) => t.tid === props.otherTid);
	const back = offset < 0;
	return (
		<Button
			aria-label={
				back ? copy.trade.header.previousTeam : copy.trade.header.nextTeam
			}
			disabled={back ? index <= 0 : index >= props.teams.length - 1}
			onClick={() => stepTeam(props, userTid, offset)}
		>
			<Icon name={back ? "chevronLeft" : "chevronRight"} />
		</Button>
	);
};

const PartnerSelect = ({ props }: { props: Props }) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<Select
			aria-label={copy.trade.header.tradeWith}
			value={props.otherTid}
			onChange={(e) => changeTeam(props, userTid, Number(e.target.value))}
		>
			{props.teams.map((t) => (
				<option key={t.tid} value={t.tid}>
					{t.region} {t.name}
				</option>
			))}
		</Select>
	);
};

const TeamPicker = ({ props }: { props: Props }) => (
	<Cluster gap="sm">
		<StepButton props={props} offset={-1} />
		<PartnerSelect props={props} />
		<StepButton props={props} offset={1} />
	</Cluster>
);

const Header = ({ props }: { props: Props }) => (
	<EntityHeader
		title={copy.trade.pageTitle}
		actions={<TeamPicker props={props} />}
		tabs={<TradeTabs value="trade" />}
	/>
);

const PartnerFacts = ({ props }: { props: Props }) => (
	<span className="tc-side-facts">
		{props.footballTrade?.otherGm ? (
			<GmLink gm={props.footballTrade.otherGm} />
		) : null}
		<span>{`${helpers.formatRecord(props)}, ${props.strategy}`}</span>
	</span>
);

const ForceTrade = ({
	value,
	onChange,
}: {
	value: boolean;
	onChange: (value: boolean) => void;
}) => (
	<label className="ds-check">
		<input
			type="checkbox"
			checked={value}
			onChange={(e) => onChange(e.target.checked)}
		/>
		{copy.trade.forceTrade}
	</label>
);

const referencesOf = (props: Props) =>
	Object.fromEntries(
		props.footballTrade.positions.map((slot) => [slot.pos, slot.starterOvr]),
	);

const useTeams = (props: Props) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return { user: teamInfoCache[userTid], other: teamInfoCache[props.otherTid] };
};

const teamName = (info: TeamInfo | undefined, fallback: string) =>
	info ? `${info.region} ${info.name}` : fallback;

const useCaps = (props: Props): [CapState, CapState] => {
	const { salaryCap, salaryCapType } = useLocal(["salaryCap", "salaryCapType"]);
	const capOf = (i: 0 | 1) =>
		capStateOf(
			{
				before: props.summary.teams[i].payrollBeforeTrade,
				after: props.summary.teams[i].payrollAfterTrade,
			},
			salaryCap,
			salaryCapType,
		);
	return [capOf(0), capOf(1)];
};

const included = (players: Props["footballTrade"]["user"]) =>
	players.filter((p) => p.included).toSorted((a, b) => b.ovr.est - a.ovr.est);

const OTHER: Record<0 | 1, Side> = { 0: "other", 1: "user" };

const useSides = (props: Props, desk: Desk): [DealSide, DealSide] => {
	const teams = useTeams(props);
	const caps = useCaps(props);
	const impact = dealImpact(props.footballTrade);
	// Each side lists what it receives, so its assets come off the other roster
	const side = (i: 0 | 1, info: TeamInfo | undefined): DealSide => {
		const from = OTHER[i];
		const fallback =
			i === 0 ? copy.terms.yourTeam.label : copy.trade.sides.theirTeam;
		return {
			mark: markOfInfo(info),
			name: teamName(info, fallback),
			shortName: info?.name ?? fallback,
			sub: i === 0 ? copy.terms.yourTeam.label : <PartnerFacts props={props} />,
			from,
			players: included(props.footballTrade[from]),
			picks: props.summary.teams[i === 0 ? 1 : 0].picks,
			changes: impact[i],
			cap: caps[i],
			toggle: desk.actions.toggle(from),
		};
	};
	return [side(0, teams.user), side(1, teams.other)];
};

const isEmptyDeal = (summary: Props["summary"]) =>
	summary.teams.every((t) => t.trade.length + t.picks.length === 0);

const BlockedReason = ({ reason }: { reason: TradeBlockedReason }) =>
	reason === "phase" ? (
		<>{copy.trade.proposal.status.windowClosed}</>
	) : (
		<TradeBlockedText reason={reason} />
	);

// The worker words every rule; a hard cap breach is restated as the one figure that matters, and any other rule keeps the worker's sentence
const ruleOf = (props: Props, sides: [DealSide, DealSide]) => {
	const breach = sides.find((side) => side.cap.blocks);
	if (breach) {
		return fill(copy.trade.proposal.status.overCap, {
			team: breach.shortName,
			amount: moneyMillions(breach.cap.over),
		});
	}
	return props.summary.warning ?? undefined;
};

const statusOf = (
	props: Props,
	sides: [DealSide, DealSide],
	blocked: TradeBlockedReason | undefined,
): Status => {
	if (isEmptyDeal(props.summary)) {
		return { kind: "empty" };
	}
	const rule = ruleOf(props, sides);
	const reasons = [
		...(blocked ? [<BlockedReason key="blocked" reason={blocked} />] : []),
		...(rule ? [rule] : []),
	];
	return reasons.length > 0 ? { kind: "blocked", reasons } : { kind: "ready" };
};

const useProposalProps = (
	props: Props,
	desk: Desk,
	inspect: ProposalProps["inspect"],
): ProposalProps => {
	const { godMode, userTid } = useLocal(["godMode", "userTid"]);
	const sides = useSides(props, desk);
	const blocked = useBlocked();
	return {
		sides,
		status: statusOf(props, sides, blocked),
		state: desk.state,
		actions: desk.actions,
		gm: props.footballTrade?.otherGm,
		canAsk: blocked === undefined,
		canPropose:
			blocked === undefined && (props.summary.enablePropose || desk.forceTrade),
		saveItem: useSaveItem(teamsOf(props, userTid)),
		extra: godMode ? (
			<ForceTrade value={desk.forceTrade} onChange={desk.setForceTrade} />
		) : null,
		references: referencesOf(props),
		inspect,
	};
};

const useAccent = (tid: number) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return teamAccentVars(teamInfoCache[tid]?.colors ?? []);
};

type Inspected = { side: Side; pid: number } | undefined;

const Rosters = ({
	props,
	desk,
	inspect,
}: {
	props: Props;
	desk: Desk;
	inspect: ProposalProps["inspect"];
}) => {
	const teams = useTeams(props);
	const common = { slots: props.footballTrade.positions };
	return (
		<>
			<RosterPanel
				{...common}
				media={<TeamMark team={markOfInfo(teams.user)} size="sm" />}
				title={teams.user?.name ?? copy.terms.yourTeam.label}
				players={props.footballTrade.user}
				picks={props.userPicks}
				showNeeds={false}
				toggle={desk.actions.toggle("user")}
				inspect={(pid) => inspect("user", pid)}
			/>
			<RosterPanel
				{...common}
				media={<TeamMark team={markOfInfo(teams.other)} size="sm" />}
				title={teams.other?.name ?? copy.trade.sides.theirTeam}
				players={props.footballTrade.other}
				picks={props.otherPicks}
				showNeeds
				toggle={desk.actions.toggle("other")}
				inspect={(pid) => inspect("other", pid)}
			/>
		</>
	);
};

const Sheet = ({
	props,
	desk,
	inspected,
	close,
}: {
	props: Props;
	desk: Desk;
	inspected: Inspected;
	close: () => void;
}) => {
	const { salaryCap, season } = useLocal(["salaryCap", "season"]);
	const teams = useTeams(props);
	const info = inspected?.side === "user" ? teams.user : teams.other;
	const players =
		inspected?.side === "user"
			? props.footballTrade.user
			: props.footballTrade.other;
	const player = players.find((p) => p.pid === inspected?.pid);
	return (
		<TradeSheet
			player={player}
			team={{
				mark: markOfInfo(info),
				name: teamName(info, ""),
				colors: info?.colors,
			}}
			starterOvr={player ? referencesOf(props)[player.pos] : undefined}
			capThousands={salaryCap}
			season={season}
			toggle={desk.actions.toggle(inspected?.side ?? "other")}
			onClose={close}
		/>
	);
};

// A trade center: the deal across the top with both teams side by side, both rosters under it at equal width, and any player one click from a sheet that leaves the offer in place
const Trade = (props: Props) => {
	useTitleBar({ title: copy.trade.pageTitle, hideBar: true });
	const desk = useDesk(props);
	const [inspected, setInspected] = useState<Inspected>();
	const inspect = (side: Side, pid: number) => setInspected({ side, pid });
	const proposal = useProposalProps(props, desk, inspect);
	const accent = useAccent(props.otherTid);
	const rostersRef = useFillViewport<HTMLDivElement>();
	return (
		<Page accent={accent}>
			<Header props={props} />
			<Grid>
				<Proposal {...proposal} />
			</Grid>
			<Grid ref={rostersRef}>
				<Rosters props={props} desk={desk} inspect={inspect} />
			</Grid>
			<Sheet
				props={props}
				desk={desk}
				inspected={inspected}
				close={() => setInspected(undefined)}
			/>
		</Page>
	);
};

export default Trade;
