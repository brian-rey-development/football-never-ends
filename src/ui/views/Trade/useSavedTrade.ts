import { useEffect, useState } from "react";
import { hashSavedTrade } from "../../../common/hashSavedTrade.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import type { MenuItem } from "@fne/ui";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";

const isEmpty = (teams: TradeTeams) =>
	teams.every((t) => t.pids.length === 0 && t.dpids.length === 0);

// Saved trades get their own tab next to the trade pages, so a deal worth revisiting can be parked and picked up later
export const useSaveItem = (teams: TradeTeams): MenuItem => {
	const hash = hashSavedTrade(teams);
	const [saved, setSaved] = useState<number | undefined>();
	useEffect(() => {
		let mounted = true;
		const load = async () => {
			const value = await toWorker("main", "getSavedTrade", hash);
			if (mounted) {
				setSaved(value);
			}
		};
		void load();
		return () => {
			mounted = false;
		};
	}, [hash]);
	const on = (saved ?? 0) > 0;
	return {
		id: "save",
		label: on ? copy.trade.save.unsave : copy.trade.save.save,
		icon: on ? "starFilled" : "star",
		disabled: saved === undefined || isEmpty(teams),
		onSelect: () => {
			const next = on ? 0 : 1;
			setSaved(next);
			void toWorker("main", "setSavedTrade", {
				saved: next,
				hash,
				tid: teams[0].tid,
			});
		},
	};
};
