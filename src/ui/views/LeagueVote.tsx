import { useState, type ReactNode } from "react";
import { Button, Checkbox, Cluster, Panel, Stack, Text } from "@fne/ui";
import { wait } from "../../common/wait.ts";
import { copy, fill } from "../copy.ts";
import { useLocal } from "../util/local.ts";

const TALLY_DELAY_MS = 2000;

type Tally = { for: number; against: number };

export type VoteStatus =
	| { type: "init" }
	| { type: "voted" }
	| ({ type: "results" } & Tally);

export const useLeagueVote = (
	cast: (vote: { userVote: boolean; override: boolean }) => Promise<Tally>,
) => {
	const [override, setOverride] = useState(false);
	const [status, setStatus] = useState<VoteStatus>({ type: "init" });

	const vote = async (userVote: boolean) => {
		if (status.type !== "init") {
			return;
		}
		setStatus({ type: "voted" });
		const results = await cast({ userVote, override });
		await wait(TALLY_DELAY_MS);
		setStatus({ type: "results", ...results });
	};

	return { override, setOverride, status, vote };
};

type VotePanelProps = {
	vote: ReturnType<typeof useLeagueVote>;
	yes: string;
	no: string;
	approved: string;
	denied: string;
	after?: ReactNode;
};

const Results = ({
	status,
	approved,
	denied,
	after,
}: Pick<VotePanelProps, "approved" | "denied" | "after"> & {
	status: Extract<VoteStatus, { type: "results" }>;
}) => {
	const passed = status.for > status.against;
	return (
		<Stack gap="sm">
			<Text tone={passed ? "win" : "loss"} as="p">
				<b>{passed ? approved : denied}</b>
			</Text>
			<Text tone={undefined} as="p">
				{fill(copy.leagueVote.finalVote, {
					for: status.for,
					against: status.against,
				})}
			</Text>
			{passed ? after : null}
		</Stack>
	);
};

const Ballot = ({
	vote: { override, setOverride, vote },
	yes,
	no,
}: Pick<VotePanelProps, "vote" | "yes" | "no">) => {
	const { godMode } = useLocal(["godMode"]);
	return (
		<Stack gap="sm">
			<Text tone="sub" as="p">
				{copy.leagueVote.question}
			</Text>
			<Cluster>
				<Button variant="primary" onClick={() => void vote(true)}>
					{yes}
				</Button>
				<Button onClick={() => void vote(false)}>{no}</Button>
			</Cluster>
			{godMode ? (
				<Checkbox
					label={copy.leagueVote.forceResult}
					checked={override}
					onChange={setOverride}
				/>
			) : null}
		</Stack>
	);
};

export const VotePanel = ({
	vote,
	yes,
	no,
	approved,
	denied,
	after,
}: VotePanelProps) => (
	<Panel title={copy.leagueVote.title} span={12}>
		{vote.status.type === "init" ? (
			<Ballot vote={vote} yes={yes} no={no} />
		) : null}
		{vote.status.type === "voted" ? (
			<Text tone="sub" as="p">
				{copy.leagueVote.gathering}
			</Text>
		) : null}
		{vote.status.type === "results" ? (
			<Results
				status={vote.status}
				approved={approved}
				denied={denied}
				after={after}
			/>
		) : null}
	</Panel>
);
