import { ButtonLink, DecisionFlowLayout, EmptyState } from "@fne/ui";
import type { View } from "@fne/contract";
import { copy, fill } from "../copy.ts";
import { TeamLogoJerseyInfo } from "../components/TeamLogoJerseyInfo.tsx";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { useLeagueVote, VoteActions, VoteSection } from "./LeagueVote.tsx";

type Props = View<"autoExpand">;

const description = (count: number) =>
	count === 1
		? copy.autoExpand.wantsOne
		: fill(copy.autoExpand.wantsMany, { count });

const OverviewLink = () => (
	<ButtonLink variant="primary" href={helpers.leagueUrl([])}>
		{copy.leagueVote.overview}
	</ButtonLink>
);

const AutoExpand = ({ newTeams }: Props) => {
	const vote = useLeagueVote(
		async ({ userVote, override }) =>
			await toWorker("main", "expandVote", { override, userVote }),
	);
	const pending = newTeams.length > 0;
	const single = newTeams.length === 1;
	return (
		<DecisionFlowLayout
			header={{
				title: copy.autoExpand.title,
				meta: pending ? description(newTeams.length) : undefined,
			}}
			title={copy.autoExpand.teams}
			actions={
				pending ? (
					<VoteActions
						vote={vote}
						yes={
							single ? copy.autoExpand.approveOne : copy.autoExpand.approveMany
						}
						no={copy.autoExpand.no}
						onPassed={
							<ButtonLink
								variant="primary"
								href={helpers.leagueUrl(["protect_players"])}
							>
								{copy.autoExpand.proceed}
							</ButtonLink>
						}
					/>
				) : (
					<OverviewLink />
				)
			}
		>
			{pending ? (
				<>
					{newTeams.map((newTeam) => (
						<TeamLogoJerseyInfo
							key={newTeam.tid}
							brandedTeam={newTeam}
							selectedTeam={newTeam}
						/>
					))}
					<VoteSection
						vote={vote}
						approved={copy.autoExpand.approved}
						denied={copy.autoExpand.denied}
					/>
				</>
			) : (
				<EmptyState>{copy.autoExpand.empty}</EmptyState>
			)}
		</DecisionFlowLayout>
	);
};

export default AutoExpand;
