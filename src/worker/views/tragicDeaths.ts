import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import {
	extraStats,
	processPlayersHallOfFame,
} from "../util/processPlayersHallOfFame.ts";
import { defineView } from "../util/defineView.ts";
import { loadAbbrevs } from "../core/player/format/index.ts";
import { createFormatter } from "../core/player/format/index.ts";

// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange"] as const;

export default defineView({
	id: "tragicDeaths",
	load: async ({ updateEvents }) => {
		// In theory should update more frequently, but the list is potentially expensive to update and rarely changes
		if (updateEvents.has("firstRun")) {
			const events = await idb.merged.events.getAll(undefined, {
				filter: (event) => event.type === "tragedy",
			});
			const eventsByPid = new Map<number, (typeof events)[number]>();

			for (const event of events) {
				// if would not be necessary if EventBBGM was typed better!
				if (event.pids) {
					for (const pid of event.pids) {
						eventsByPid.set(pid, event);
					}
				}
			}
			const pids = Array.from(eventsByPid.keys());

			const stats = ["keyStats", "av"] as const;
			const formatOptions = {
				attrs: [
					"pid",
					"firstName",
					"lastName",
					"draft",
					"diedYear",
					"ageAtDeath",
					"statsTids",
					"hof",
				],
				ratings: ["season", "ovr", "pos", ...scoutedRanges],
				stats: ["season", "abbrev", "tid", ...stats, ...extraStats],
				fuzz: true,
			} as const;
			const abbrevs = await loadAbbrevs(formatOptions);
			const formatPlayer = createFormatter(formatOptions, abbrevs);

			const players = (
				await idb.merged.players.getAll({ pids }, { map: formatPlayer })
			).filter((p) => p !== undefined);

			const players2 = addFirstNameShort(processPlayersHallOfFame(players)).map(
				(p) => {
					const event = eventsByPid.get(p.pid);
					const details =
						event?.text !== undefined
							? helpers.correctLinkLid(g.get("lid"), event.text)
							: "";
					return {
						...p,
						details,
					};
				},
			);

			return {
				players: players2,
				stats,
			};
		}
	},
});
