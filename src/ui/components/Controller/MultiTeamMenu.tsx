import type { ChangeEvent } from "react";
import { toWorker } from "../../util/toWorker.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { orderBy } from "../../../common/utils.ts";
import { useLocal } from "../../util/local.ts";
import { Select } from "@fne/ui";
import { copy } from "../../copy.ts";

const setUserTid = async (userTid: number) => {
	await toWorker("main", "updateGameAttributes", {
		userTid,
	});
	realtimeUpdate(["firstRun"]);
};

const handleChange = async (event: ChangeEvent<HTMLSelectElement>) => {
	const userTid = Number.parseInt(event.target.value);
	await setUserTid(userTid);
};

export const MultiTeamMenu = () => {
	const state = useLocal([
		"stickyFormButtons",
		"teamInfoCache",
		"userTid",
		"userTids",
	]);

	// Hide if not multi team or not loaded yet
	if (state.userTids.length <= 1 || state.stickyFormButtons) {
		return null;
	}

	const teams = orderBy(
		state.userTids.map((tid) => ({
			region: state.teamInfoCache[tid]?.region,
			name: state.teamInfoCache[tid]?.name,
			tid,
		})),
		["region", "name", "tid"],
	);

	const ind = teams.findIndex((t) => t.tid === state.userTid);

	const prev = async () => {
		const t = teams[ind - 1] ?? teams.at(-1);

		if (t !== undefined) {
			await setUserTid(t.tid);
		}
	};
	const next = async () => {
		const t = teams[ind + 1] ?? teams[0];

		if (t !== undefined) {
			await setUserTid(t.tid);
		}
	};

	return (
		<div className="multi-team-menu">
			<button
				type="button"
				className="multi-team-step"
				onClick={prev}
				title={copy.multiTeamMenu.previous}
				aria-label={copy.multiTeamMenu.previous}
			>
				<span className="glyphicon glyphicon-menu-left" />
			</button>
			<div className="multi-team-select">
				<Select
					aria-label={copy.terms.team.label}
					onChange={handleChange}
					value={state.userTid}
				>
					{teams.map((t) => (
						<option key={t.tid} value={t.tid}>
							{t.region} {t.name}
						</option>
					))}
				</Select>
			</div>
			<button
				type="button"
				className="multi-team-step"
				onClick={next}
				title={copy.multiTeamMenu.next}
				aria-label={copy.multiTeamMenu.next}
			>
				<span className="glyphicon glyphicon-menu-right" />
			</button>
		</div>
	);
};
