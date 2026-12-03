import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { toolPage } from "../../components/ToolFrame.tsx";
import { PHASE } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import AutoSave from "./AutoSave.tsx";
import { RandomizeContracts } from "./RandomizeContracts.tsx";
import WorkerConsole from "./WorkerConsole.tsx";

const DangerZoneForm = ({ autoSave }: View<"dangerZone">) => {
	useTitleBar({
		hideBar: true,
		title: copy.dangerZone.title,
	});

	const { godMode, phase } = useLocal(["godMode", "phase"]);

	return (
		<>
			{!godMode ? (
				<div>
					<span className="alert alert-warning d-inline-block">
						{richInline(copy.dangerZone.godModeOnly, {
							link: (
								<a href={helpers.leagueUrl(["god_mode"])}>
									{copy.dangerZone.godModeLink}
								</a>
							),
						})}
					</span>
				</div>
			) : null}
			<div className="row">
				<div className="col-md-6">
					<h2>{copy.dangerZone.skip.title}</h2>

					<p className="alert alert-danger">
						{richInline(copy.dangerZone.skip.warning)}
					</p>

					<div className="btn-group mb-5">
						<button
							type="button"
							className="btn btn-light-bordered"
							disabled={!godMode}
							onClick={() => {
								toWorker("toolsMenu", "skipToPlayoffs", undefined);
							}}
						>
							{copy.dangerZone.skip.playoffs}
						</button>
						<button
							type="button"
							className="btn btn-light-bordered"
							disabled={!godMode}
							onClick={() => {
								toWorker("toolsMenu", "skipToBeforeDraft", undefined);
							}}
						>
							{copy.dangerZone.skip.beforeDraft}
						</button>
						<button
							type="button"
							className="btn btn-light-bordered"
							disabled={!godMode}
							onClick={() => {
								toWorker("toolsMenu", "skipToAfterDraft", undefined);
							}}
						>
							{copy.dangerZone.skip.afterDraft}
						</button>
						<button
							type="button"
							className="btn btn-light-bordered"
							disabled={!godMode}
							onClick={() => {
								toWorker("toolsMenu", "skipToPreseason", undefined);
							}}
						>
							{copy.dangerZone.skip.preseason}
						</button>
					</div>

					<h2>{copy.dangerZone.tradeDeadline.title}</h2>

					<p>{copy.dangerZone.tradeDeadline.desc}</p>

					{phase !== PHASE.REGULAR_SEASON &&
					phase !== PHASE.AFTER_TRADE_DEADLINE ? (
						<p className="text-warning">{copy.dangerZone.regularSeasonOnly}</p>
					) : null}

					{phase === PHASE.AFTER_TRADE_DEADLINE ? (
						<button
							type="button"
							className="btn btn-god-mode"
							disabled={!godMode}
							onClick={() => {
								toWorker("main", "toggleTradeDeadline", undefined);
							}}
						>
							{copy.dangerZone.tradeDeadline.toBefore}
						</button>
					) : (
						<button
							type="button"
							className="btn btn-god-mode"
							disabled={phase !== PHASE.REGULAR_SEASON || !godMode}
							onClick={() => {
								toWorker("main", "toggleTradeDeadline", undefined);
							}}
						>
							{copy.dangerZone.tradeDeadline.toAfter}
						</button>
					)}

					<div className="mt-5">
						<h2>{copy.dangerZone.allStar.title}</h2>

						<p>{copy.dangerZone.allStar.desc}</p>

						<p>{copy.dangerZone.allStar.extra}</p>

						{phase !== PHASE.REGULAR_SEASON &&
						phase !== PHASE.AFTER_TRADE_DEADLINE ? (
							<p className="text-warning">
								{copy.dangerZone.regularSeasonOnly}
							</p>
						) : null}

						<button
							type="button"
							className="btn btn-god-mode"
							disabled={
								(phase !== PHASE.REGULAR_SEASON &&
									phase !== PHASE.AFTER_TRADE_DEADLINE) ||
								!godMode
							}
							onClick={async () => {
								await toWorker("main", "allStarGameNow", undefined);

								showNotification({
									text: copy.dangerZone.allStar.scheduled,
									type: "info",
								});
							}}
						>
							{copy.dangerZone.allStar.schedule}
						</button>
					</div>

					<div className="mt-5">
						<RandomizeContracts godMode={godMode} />
					</div>
				</div>

				<div className="col-md-6 mt-5 mt-sm-0">
					<h2>{copy.dangerZone.autoSave.title}</h2>

					{copy.dangerZone.autoSave.paragraphs.map((text) => (
						<p key={text}>{text}</p>
					))}

					<AutoSave autoSave={autoSave} godMode={godMode} />

					<h2 className="mt-5">{copy.dangerZone.workerConsole.title}</h2>

					<p>{copy.dangerZone.workerConsole.desc}</p>

					<p className="alert alert-danger">
						{richInline(copy.dangerZone.workerConsole.warning)}
					</p>

					<WorkerConsole godMode={godMode} />
				</div>
			</div>
		</>
	);
};

export const DangerZone = toolPage(DangerZoneForm, {
	context: "Tools",
	title: copy.dangerZone.title,
	details: [copy.dangerZone.details],
});
