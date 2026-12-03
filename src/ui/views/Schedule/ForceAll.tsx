import { useState } from "react";
import allowForceTie from "../../../common/allowForceTie.ts";
import type { View } from "@fne/contract";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { Menu } from "@fne/ui";
import { copy } from "../../copy.ts";

type ForceType = "win" | "lose" | "tie" | "none";

// God Mode control that forces the result of every upcoming game, so ForceWin rows remount through onForced to show the new value
export const ForceAll = ({
	tid,
	ties,
	className,
	onForced,
}: Pick<View<"schedule">, "tid" | "ties"> & {
	className?: string;
	onForced: () => void;
}) => {
	const { phase } = useLocal(["phase"]);
	const [forcing, setForcing] = useState(false);

	const run = async (type: ForceType) => {
		setForcing(true);
		await toWorker("main", "setForceWinAll", { tid, type });
		onForced();
		setForcing(false);
	};
	const force = (type: ForceType) => () => void run(type);

	// Any pair of teams works here, it only checks whether ties are possible at all
	const tiesAllowed = allowForceTie({
		homeTid: 0,
		awayTid: 0,
		phase,
		ties,
	});

	return (
		<Menu
			label={copy.schedule.forceAll.label}
			trigger={copy.schedule.forceAll.label}
			disabled={forcing}
			items={[
				{
					id: "win",
					label: copy.schedule.forceAll.win,
					icon: "check",
					onSelect: force("win"),
				},
				{
					id: "lose",
					label: copy.schedule.forceAll.lose,
					icon: "close",
					onSelect: force("lose"),
				},
				...(tiesAllowed
					? [
							{
								id: "tie",
								label: copy.schedule.forceAll.tie,
								icon: "equal" as const,
								onSelect: force("tie"),
							},
						]
					: []),
				{
					id: "none",
					label: copy.schedule.forceAll.reset,
					icon: "undo",
					onSelect: force("none"),
				},
			]}
		/>
	);
};

export const useScheduleTitleBar = (tid: number) => {
	useTitleBar({
		title: copy.schedule.title,
		hideBar: true,
		dropdown: {
			fields: [{ key: "team", options: { type: "teams" }, value: tid }],
			view: "schedule",
		},
	});
};
