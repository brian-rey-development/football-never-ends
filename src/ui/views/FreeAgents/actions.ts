import { catchAction } from "../../util/runAction.ts";
import type { ScoutingStatus } from "@fne/football";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import type { Availability, Fix, MenuItem } from "@fne/ui";
import { showSignUndo } from "../../components/NegotiateButtons.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { canAfford, shortfall, type CapRules } from "./model.ts";
import { money } from "../../components/domain/money.ts";

export type MarketActionContext = {
	rules: CapRules;
	busy: boolean;
	season: number;
	negotiate: (pid: number) => Promise<void>;
	// Why signing is closed for the whole screen, such as the phase or spectator mode, said before any per-player reason
	lock?: string;
};

// Why an action is unavailable, in words that name the consequence, and the screen that lifts the block when there is one
export type Block = { text: string; fix?: Fix };

const {
	overCap: OVER_CAP,
	simRunning: SIM_RUNNING,
	refuses: REFUSES,
} = copy.market.blocked;

export const sign = (p: MarketPlayer) =>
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

const lockBlock = (p: MarketPlayer, ctx: MarketActionContext) => {
	if (ctx.lock) {
		return { text: ctx.lock };
	}
	if (ctx.busy) {
		return { text: SIM_RUNNING };
	}
	return p.mood?.willing ? undefined : { text: REFUSES };
};

export const negotiateBlock = (
	p: MarketPlayer,
	ctx: MarketActionContext,
): Block | undefined => lockBlock(p, ctx);

export const signBlock = (
	p: MarketPlayer,
	ctx: MarketActionContext,
): Block | undefined => {
	const locked = lockBlock(p, ctx);
	if (locked || canAfford(p.asking, ctx.rules)) {
		return locked;
	}
	return {
		text: fill(OVER_CAP, { amount: money(shortfall(p.asking, ctx.rules)) }),
		fix: {
			href: helpers.leagueUrl(["roster"]),
			label: copy.market.blocked.capFix,
		},
	};
};

// The props a Button takes, so a blocked action is disabled with its reason and an open one carries nothing
export const availability = (block: Block | undefined): Availability =>
	block ? { disabled: true, reason: block.text } : {};

const signItem = (p: MarketPlayer, ctx: MarketActionContext): MenuItem => {
	const blocked = signBlock(p, ctx);
	return {
		id: "sign",
		label: fill(copy.market.actions.signFor, {
			salary: money(p.asking),
			exp: p.exp,
		}),
		icon: "check",
		disabled: blocked !== undefined,
		title: blocked?.text,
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
	disabled: negotiateBlock(p, ctx) !== undefined,
	title: negotiateBlock(p, ctx)?.text,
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
