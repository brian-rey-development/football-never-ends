import { ButtonLink, Grid, Page, PageHeader, Panel, Stack } from "@fne/ui";
import type { View } from "@fne/contract";
import { copy, fill } from "../copy.ts";
import { TeamLogoJerseyInfo } from "../components/TeamLogoJerseyInfo.tsx";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { useLeagueVote, VotePanel } from "./LeagueVote.tsx";

const AutoExpand = ({ newTeams }: View<"autoExpand">) => {
	const vote = useLeagueVote(
		async ({ userVote, override }) =>
			await toWorker("main", "expandVote", { override, userVote }),
	);
	const single = newTeams.length === 1;
	return (
		<Page>
			<PageHeader
				title={copy.autoExpand.title}
				meta={
					single
						? copy.autoExpand.wantsOne
						: fill(copy.autoExpand.wantsMany, { count: newTeams.length })
				}
			/>
			<Grid>
				<Panel title={copy.autoExpand.teams} span={12}>
					<Stack gap="lg">
						{newTeams.map((newTeam, i) => (
							<TeamLogoJerseyInfo
								key={i}
								brandedTeam={newTeam}
								selectedTeam={newTeam}
							/>
						))}
					</Stack>
				</Panel>
				<VotePanel
					vote={vote}
					yes={
						single ? copy.autoExpand.approveOne : copy.autoExpand.approveMany
					}
					no={copy.autoExpand.no}
					approved={copy.autoExpand.approved}
					denied={copy.autoExpand.denied}
					after={
						<div>
							<ButtonLink
								variant="primary"
								href={helpers.leagueUrl(["protect_players"])}
							>
								{copy.autoExpand.proceed}
							</ButtonLink>
						</div>
					}
				/>
			</Grid>
		</Page>
	);
};

export default AutoExpand;
