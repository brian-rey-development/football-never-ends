import { catchAction } from "../../util/runAction.ts";
import type { ScoutingStatus } from "@fne/football";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { type MenuItem } from "@fne/ui";
import { showSignUndo } from "../../components/NegotiateButtons.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { canAfford, type CapRules } from "./model.ts";
import { money } from "../../components/domain/money.ts";

export type MarketActionContext = {
	rules: CapRules;
	busy: boolean;
	season: number;
	negotiate: (pid: number) => Promise<void>;
};

const {
	overCap: OVER_CAP,
	simRunning: SIM_RUNNING,
	refuses: REFUSES,
} = copy.market.blocked;

const sign = (p: MarketPlayer) =>
	catchAction(async () => {
		const response = await toWorker("main", "acceptContractNegotiation", {
			pid: p.pid,
			amount: p.asking,
			exp: p.exp,
		});
		if (typeof response === "string") {
			showNotification({ type: "error", text: response });
		} else {
			showSignUndo({ name: p.name, undoKey: response });
		}
	});

const blockedReason = (p: MarketPlayer, ctx: MarketActionContext) => {
	if (ctx.busy) {
		return SIM_RUNNING;
	}
	if (!p.mood?.willing) {
		return REFUSES;
	}
	return canAfford(p.asking, ctx.rules) ? undefined : OVER_CAP;
};

const signItem = (p: MarketPlayer, ctx: MarketActionContext): MenuItem => {
	const blocked = blockedReason(p, ctx);
	return {
		id: "sign",
		label: fill(copy.market.actions.sign, {
			salary: money(p.asking),
			exp: p.exp,
		}),
		icon: "check",
		disabled: blocked !== undefined,
		title: blocked,
		onSelect: () => void sign(p),
	};
};

const negotiateItem = (
	p: MarketPlayer,
	ctx: MarketActionContext,
): MenuItem => ({
	id: "negotiate",
	label: copy.market.actions.negotiate,
	icon: "transactions",
	disabled: ctx.busy || !p.mood?.willing,
	title: ctx.busy ? SIM_RUNNING : p.mood?.willing ? undefined : REFUSES,
	onSelect: () => void ctx.negotiate(p.pid),
});

export const watchItem = (
	p: Pick<MarketPlayer, "pid" | "watch">,
): MenuItem => ({
	id: "watch",
	label: p.watch
		? copy.market.actions.watchRemove
		: copy.market.actions.watchAdd,
	icon: p.watch ? "starFilled" : "star",
	onSelect: () =>
		void catchAction(() =>
			toWorker("main", "updatePlayerWatch", {
				pid: p.pid,
				watch: p.watch ? 0 : 1,
			}),
		),
});

export const compareItem = (
	p: Pick<MarketPlayer, "pid">,
	season: number,
): MenuItem => ({
	id: "compare",
	label: copy.market.actions.compare,
	icon: "compare",
	href: helpers.leagueUrl(["compare_players", `${p.pid}-${season}-r`]),
});

type Scoutable = { pid: number; scouting: ScoutingStatus };

const sendReportRequest = (p: Scoutable) =>
	catchAction(async () => {
		const result = await (p.scouting.pending
			? toWorker("main", "cancelScoutingReport", p.pid)
			: toWorker("main", "requestScoutingReport", p.pid));
		if (!result.success) {
			showNotification({ type: "error", text: result.message });
		}
	});

// The worker's reasons are sentences, and tips carry no final period
const tipOf = (reason: string) => reason.replace(/\.$/, "");

export const reportItem = (p: Scoutable): MenuItem => {
	const blocked = !p.scouting.pending && p.scouting.block !== undefined;
	return {
		id: "report",
		label: p.scouting.pending
			? copy.market.actions.reportCancel
			: copy.market.actions.reportRequest,
		icon: "search",
		disabled: blocked,
		title: blocked && p.scouting.block ? tipOf(p.scouting.block) : undefined,
		onSelect: () => void sendReportRequest(p),
	};
};

const reportItems = (p: MarketPlayer): MenuItem[] =>
	p.scouting ? [reportItem({ pid: p.pid, scouting: p.scouting })] : [];

export const signingActions =
	(ctx: MarketActionContext) =>
	(p: MarketPlayer): MenuItem[] => [
		signItem(p, ctx),
		negotiateItem(p, ctx),
		...reportItems(p),
		watchItem(p),
		compareItem(p, ctx.season),
	];

const releaseItem = (
	p: MarketPlayer,
	release: (p: MarketPlayer) => Promise<unknown>,
): MenuItem => ({
	id: "release",
	label: copy.market.actions.release,
	icon: "release",
	danger: true,
	onSelect: () => void release(p),
});

export const resigningActions =
	(ctx: MarketActionContext, release: (p: MarketPlayer) => Promise<unknown>) =>
	(p: MarketPlayer): MenuItem[] => [
		...signingActions(ctx)(p),
		releaseItem(p, release),
	];

export const viewingActions =
	(season: number) =>
	(p: MarketPlayer): MenuItem[] => [
		...reportItems(p),
		watchItem(p),
		compareItem(p, season),
	];
