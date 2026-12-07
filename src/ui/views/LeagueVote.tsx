import { useState, type ReactNode } from "react";
import {
	Button,
	ButtonLink,
	Checkbox,
	SectionHeading,
	Stack,
	Text,
} from "@fne/ui";
import { wait } from "../../common/wait.ts";
import { copy, fill } from "../copy.ts";
import { helpers } from "../util/helpers.ts";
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

type Vote = ReturnType<typeof useLeagueVote>;

const passed = (status: Extract<VoteStatus, { type: "results" }>) =>
	status.for > status.against;

type BodyProps = {
	vote: Vote;
	approved: string;
	denied: string;
};

const Results = ({
	status,
	approved,
	denied,
}: Pick<BodyProps, "approved" | "denied"> & {
	status: Extract<VoteStatus, { type: "results" }>;
}) => (
	<Stack gap="sm">
		<Text tone={passed(status) ? "win" : "loss"} as="p">
			<b>{passed(status) ? approved : denied}</b>
		</Text>
		<Text tone={undefined} as="p">
			{fill(copy.leagueVote.finalVote, {
				for: status.for,
				against: status.against,
			})}
		</Text>
	</Stack>
);

const Ballot = ({ vote: { override, setOverride } }: { vote: Vote }) => {
	const { godMode } = useLocal(["godMode"]);
	return (
		<Stack gap="sm">
			<Text tone="sub" as="p">
				{copy.leagueVote.question}
			</Text>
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

// The vote's question and, once cast, its tally, as a section of the decision panel
export const VoteSection = ({ vote, approved, denied }: BodyProps) => (
	<>
		<SectionHeading>{copy.leagueVote.title}</SectionHeading>
		{vote.status.type === "init" ? <Ballot vote={vote} /> : null}
		{vote.status.type === "voted" ? (
			<Text tone="sub" as="p">
				{copy.leagueVote.gathering}
			</Text>
		) : null}
		{vote.status.type === "results" ? (
			<Results status={vote.status} approved={approved} denied={denied} />
		) : null}
	</>
);

type ActionsProps = {
	vote: Vote;
	yes: string;
	no: string;
	onPassed?: ReactNode;
};

const OverviewLink = () => (
	<ButtonLink variant="primary" href={helpers.leagueUrl([])}>
		{copy.leagueVote.overview}
	</ButtonLink>
);

// The ballot while the vote is open, then the one way forward once it has been counted
export const VoteActions = ({ vote, yes, no, onPassed }: ActionsProps) => {
	const { status } = vote;
	if (status.type === "init") {
		return (
			<>
				<Button onClick={() => void vote.vote(false)}>{no}</Button>
				<Button variant="primary" onClick={() => void vote.vote(true)}>
					{yes}
				</Button>
			</>
		);
	}
	if (status.type === "voted") {
		return (
			<Button variant="primary" busy>
				{copy.leagueVote.voted}
			</Button>
		);
	}
	return passed(status) && onPassed ? onPassed : <OverviewLink />;
};
