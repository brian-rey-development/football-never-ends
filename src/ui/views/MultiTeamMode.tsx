import { copy } from "../copy.ts";
import { richInline } from "../util/richText.tsx";
import { toolPage } from "../components/ToolFrame.tsx";
import { useRef } from "react";
import { PHASE } from "../../common/constants.ts";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";
import type { View } from "@fne/contract";
import { orderBy } from "../../common/utils.ts";
import { useLocal } from "../util/local.ts";

const handleAutoSort = async (tids: number[]) => {
	await toWorker("main", "autoSortRoster", { tids });
};

const MultiTeamMode = ({ teams }: View<"multiTeamMode">) => {
	const { godMode, phase, userTid, userTids } = useLocal([
		"godMode",
		"phase",
		"userTid",
		"userTids",
	]);

	const notificationShown = useRef(false);

	const showNotification2 = () => {
		if (!notificationShown.current) {
			notificationShown.current = true;
			showNotification({
				text: copy.multiTeamMode.switchHint,
				type: "info",
			});
		}
	};

	const toggleTid = async (tid: number) => {
		let newUserTids;
		if (userTids.includes(tid)) {
			newUserTids = userTids.filter((tid2) => tid2 !== tid);
		} else {
			newUserTids = [...userTids, tid];
		}

		if (newUserTids.length < 1) {
			return;
		}

		const gameAttributes: {
			userTids: number[];
			userTid?: number;
		} = { userTids: newUserTids };
		if (!newUserTids.includes(userTid)) {
			gameAttributes.userTid = newUserTids[0];
		}

		await toWorker("main", "updateMultiTeamMode", gameAttributes);

		if (userTids.length === 1 && newUserTids.length > 1) {
			showNotification2();
		}
	};

	useTitleBar({
		hideBar: true,
		title: copy.multiTeamMode.pageTitle,
	});

	if (!godMode) {
		return (
			<div>
				<h2>{copy.multiTeamMode.error}</h2>
				<p>
					{richInline(copy.multiTeamMode.needGodMode, {
						link: (
							<a href={helpers.leagueUrl(["god_mode"])}>
								{copy.multiTeamMode.godMode}
							</a>
						),
					})}
				</p>
			</div>
		);
	}

	if (phase === PHASE.RESIGN_PLAYERS) {
		return (
			<div>
				<h2>{copy.multiTeamMode.error}</h2>
				<p>{copy.multiTeamMode.resigning}</p>
			</div>
		);
	}

	let statusText;
	if (userTids.length === 1) {
		statusText = (
			<span>
				{richInline(copy.multiTeamMode.statusDisabled, {
					label: (
						<b className="text-danger">{copy.multiTeamMode.disabledLabel}</b>
					),
				})}
			</span>
		);
	} else if (userTids.length > 1) {
		statusText = (
			<span>
				{richInline(copy.multiTeamMode.statusEnabled, {
					label: (
						<b className="text-success">{copy.multiTeamMode.enabledLabel}</b>
					),
				})}
			</span>
		);
	} else {
		statusText = (
			<span>
				{richInline(copy.multiTeamMode.statusError, {
					label: <b className="text-danger">{copy.multiTeamMode.errorLabel}</b>,
				})}
			</span>
		);
	}

	return (
		<>
			<p>{copy.multiTeamMode.intro}</p>

			<ul>
				<li>{copy.multiTeamMode.reasons.control}</li>
				<li>{copy.multiTeamMode.reasons.local}</li>
				<li>{copy.multiTeamMode.reasons.online}</li>
			</ul>

			<p>{statusText}</p>

			<div className="d-flex gap-2 mb-3">
				<button
					type="button"
					className="btn btn-secondary"
					onClick={async () => {
						await toWorker("main", "updateMultiTeamMode", {
							userTids: teams.map((t) => t.tid),
						});
						showNotification2();
					}}
				>
					{copy.multiTeamMode.selectAll}
				</button>
				{userTids.length > 1 ? (
					<button
						type="button"
						className="btn btn-danger"
						onClick={async () => {
							await toWorker("main", "updateMultiTeamMode", {
								userTids: [userTid],
							});
						}}
					>
						{copy.multiTeamMode.disable}
					</button>
				) : null}
			</div>

			<div
				style={{
					columnWidth: 175,
					columnGap: "2rem",
					maxWidth: 1200,
				}}
			>
				{orderBy(teams, ["region", "name", "tid"]).map((t) => (
					<div className="form-check" key={t.tid}>
						<label className="form-check-label py-2 py-md-0 d-block d-md-inline-block">
							<input
								className="form-check-input"
								type="checkbox"
								checked={userTids.includes(t.tid)}
								onChange={async () => {
									await toggleTid(t.tid);
								}}
							/>
							{t.region} {t.name}
						</label>
					</div>
				))}
			</div>

			<h1 className="mt-3">{copy.multiTeamMode.controlsTitle}</h1>

			<p>{copy.multiTeamMode.controlsIntro}</p>

			<div className="d-flex gap-2">
				<button
					className="btn btn-secondary"
					onClick={() => handleAutoSort(userTids)}
				>
					{copy.multiTeamMode.autoSort}
				</button>
			</div>
		</>
	);
};

export default toolPage(MultiTeamMode, {
	context: copy.manageTeams.context,
	title: copy.multiTeamMode.title,
	details: [copy.multiTeamMode.detail],
});
