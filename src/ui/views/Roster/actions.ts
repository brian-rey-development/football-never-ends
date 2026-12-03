import { copy } from "../../copy.ts";
import type { FootballRoster, RosterPlayer } from "@fne/football";
import type { MenuItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import { releasePlayer } from "./releasePlayer.tsx";

const compareUrl = (p: RosterPlayer, season: number) =>
	helpers.leagueUrl(["compare_players", `${p.pid}-${season}-r`]);

const tradeItem = (p: RosterPlayer, own: boolean): MenuItem => ({
	id: "trade",
	label: own
		? copy.players.shared.addToTradingBlock
		: copy.roster.actions.explore,
	icon: "transactions",
	disabled: p.untradable,
	title: p.untradable ? p.untradableMsg : undefined,
	onSelect: () =>
		own
			? toWorker("actions", "addToTradingBlock", { pids: [p.pid] })
			: toWorker("actions", "tradeFor", { pid: p.pid }),
});

const watchItem = (p: RosterPlayer): MenuItem => ({
	id: "watch",
	label: p.watch
		? copy.players.shared.removeFromWatchlist
		: copy.players.shared.addToWatchlist,
	icon: p.watch ? "starFilled" : "star",
	onSelect: () =>
		toWorker("main", "updatePlayerWatch", {
			pid: p.pid,
			watch: p.watch ? 0 : 1,
		}),
});

const releaseItem = (p: RosterPlayer, roster: FootballRoster): MenuItem => ({
	id: "release",
	label: copy.roster.actions.release,
	icon: "release",
	danger: true,
	disabled: !roster.canRelease,
	title: roster.canRelease ? undefined : copy.roster.actions.releaseBlocked,
	onSelect: () => releasePlayer(p),
});

export const playerActions =
	(roster: FootballRoster, season: number) =>
	(p: RosterPlayer): MenuItem[] => [
		{
			id: "view",
			label: copy.roster.actions.view,
			icon: "account",
			href: helpers.leagueUrl(["player", p.pid]),
		},
		{
			id: "compare",
			label: copy.roster.actions.compare,
			icon: "compare",
			href: compareUrl(p, season),
		},
		tradeItem(p, roster.own),
		watchItem(p),
		...(roster.own ? [releaseItem(p, roster)] : []),
	];
