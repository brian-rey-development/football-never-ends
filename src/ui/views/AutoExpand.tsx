import { copy, fill } from "../copy.ts";
import { toolPage } from "../components/ToolFrame.tsx";
import { useState } from "react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import type { View } from "@fne/contract";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { TeamLogoJerseyInfo } from "../components/TeamLogoJerseyInfo.tsx";
import { wait } from "../../common/wait.ts";
import { AutoRelocateExpandSubmit } from "./AutoRelocate.tsx";

const AutoExpand = ({ newTeams }: View<"autoExpand">) => {
	useTitleBar({
		hideBar: true,
		title: copy.autoExpand.voteTitle,
	});

	const [override, setOverride] = useState(false);

	const [status, setStatus] = useState<
		| {
				type: "init";
		  }
		| {
				type: "voted";
		  }
		| {
				type: "results";
				for: number;
				against: number;
		  }
	>({ type: "init" });

	const vote = async (userVote: boolean) => {
		if (status.type !== "init") {
			return;
		}
		setStatus({
			type: "voted",
		});

		const results = await toWorker("main", "expandVote", {
			override,
			userVote,
		});

		await wait(2000);

		setStatus({
			type: "results",
			...results,
		});
	};

	return (
		<>
			<div className="mb-5 fs-5">
				{newTeams.length === 1
					? copy.autoExpand.wantsOne
					: fill(copy.autoExpand.wantsMany, { count: newTeams.length })}
			</div>

			<div className="d-flex flex-wrap gap-5 mb-5">
				{newTeams.map((newTeam, i) => (
					<TeamLogoJerseyInfo
						key={i}
						brandedTeam={newTeam}
						selectedTeam={newTeam}
					/>
				))}
			</div>

			<AutoRelocateExpandSubmit
				override={override}
				setOverride={setOverride}
				status={status}
				vote={vote}
				voteTextYes={
					newTeams.length === 1
						? copy.autoExpand.approveOne
						: copy.autoExpand.approveMany
				}
				voteTextNo={copy.autoExpand.no}
				resultTextYes={copy.autoExpand.approved}
				resultTextNo={copy.autoExpand.denied}
			/>

			{status.type === "results" && status.for > status.against ? (
				<a
					href={helpers.leagueUrl(["protect_players"])}
					className="btn btn-primary mt-5"
				>
					{copy.autoExpand.proceed}
				</a>
			) : null}
		</>
	);
};

export default toolPage(AutoExpand, {
	context: copy.autoRelocate.context,
	title: copy.autoExpand.title,
});
