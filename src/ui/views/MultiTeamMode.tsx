import { useRef, type ReactNode } from "react";
import {
	Button,
	Checkbox,
	Cluster,
	DecisionFlowLayout,
	FormGrid,
	Notice,
	SectionHeading,
	Stack,
	Text,
	TextLink,
} from "@fne/ui";
import type { View } from "@fne/contract";
import { PHASE } from "../../common/constants.ts";
import { orderBy } from "../../common/utils.ts";
import { copy } from "../copy.ts";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { richInline } from "../util/richText.tsx";
import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";

const TEAM_COLUMNS = 3;

type Controlled = { userTid: number; userTids: number[] };

// The switch menu appears once more than one team is controlled, and one hint is enough per visit
const useMultiTeamState = ({ userTid, userTids }: Controlled) => {
	const hintShown = useRef(false);

	const showHint = () => {
		if (!hintShown.current) {
			hintShown.current = true;
			showNotification({ text: copy.multiTeamMode.switchHint, type: "info" });
		}
	};

	const setTids = async (newUserTids: number[]) => {
		if (newUserTids.length < 1) {
			return;
		}
		await toWorker("main", "updateMultiTeamMode", {
			userTids: newUserTids,
			...(newUserTids.includes(userTid) ? {} : { userTid: newUserTids[0] }),
		});
		if (userTids.length === 1 && newUserTids.length > 1) {
			showHint();
		}
	};

	const selectAll = async (tids: number[]) => {
		await toWorker("main", "updateMultiTeamMode", { userTids: tids });
		showHint();
	};

	const disable = async () => {
		await toWorker("main", "updateMultiTeamMode", { userTids: [userTid] });
	};

	return { setTids, selectAll, disable };
};

const hintOf = (numControlled: number): string => {
	const hints = copy.multiTeamMode.hints;
	if (numControlled === 1) {
		return hints.disabled;
	}
	return numControlled > 1 ? hints.enabled : hints.error;
};

const blockedReason = (godMode: boolean, phase: number): ReactNode => {
	if (!godMode) {
		return richInline(copy.multiTeamMode.needGodMode, {
			link: (
				<TextLink href={helpers.leagueUrl(["god_mode"])}>
					{copy.multiTeamMode.godMode}
				</TextLink>
			),
		});
	}
	return phase === PHASE.RESIGN_PLAYERS ? copy.multiTeamMode.resigning : null;
};

const TeamChoices = ({
	teams,
	state,
}: {
	teams: View<"multiTeamMode">["teams"];
	state: ReturnType<typeof useMultiTeamState>;
}) => {
	const { userTids } = useLocal(["userTids"]);
	const toggle = (tid: number, checked: boolean) =>
		state.setTids(
			checked ? [...userTids, tid] : userTids.filter((other) => other !== tid),
		);
	return (
		<Stack gap="sm">
			<Cluster spread>
				<Text tone="sub">{hintOf(userTids.length)}</Text>
				<Cluster>
					<Button onClick={() => state.selectAll(teams.map((t) => t.tid))}>
						{copy.multiTeamMode.selectAll}
					</Button>
					{userTids.length > 1 ? (
						<Button variant="danger" onClick={state.disable}>
							{copy.multiTeamMode.disable}
						</Button>
					) : null}
				</Cluster>
			</Cluster>
			<FormGrid columns={TEAM_COLUMNS}>
				{orderBy(teams, ["region", "name", "tid"]).map((t) => (
					<Checkbox
						key={t.tid}
						label={`${t.region} ${t.name}`}
						checked={userTids.includes(t.tid)}
						onChange={(checked) => toggle(t.tid, checked)}
					/>
				))}
			</FormGrid>
		</Stack>
	);
};

const Controls = ({ tids }: { tids: number[] }) => (
	<Stack gap="sm">
		<SectionHeading>{copy.multiTeamMode.controlsTitle}</SectionHeading>
		<Text tone="sub" as="p">
			{copy.multiTeamMode.controlsIntro}
		</Text>
		<div>
			<Button
				onClick={async () => {
					await toWorker("main", "autoSortRoster", { tids });
				}}
			>
				{copy.multiTeamMode.autoSort}
			</Button>
		</div>
	</Stack>
);

const Uses = () => (
	<Stack gap="sm">
		<SectionHeading>{copy.multiTeamMode.usesTitle}</SectionHeading>
		<ul>
			<li>{copy.multiTeamMode.reasons.control}</li>
			<li>{copy.multiTeamMode.reasons.local}</li>
			<li>{copy.multiTeamMode.reasons.online}</li>
		</ul>
	</Stack>
);

// The choices apply the moment they are made, so the page has no save action and each button sits beside what it changes
const MultiTeamMode = ({ teams }: View<"multiTeamMode">) => {
	const { godMode, phase, userTid, userTids } = useLocal([
		"godMode",
		"phase",
		"userTid",
		"userTids",
	]);
	const state = useMultiTeamState({ userTid, userTids });
	const blocked = blockedReason(godMode, phase);
	const T = copy.multiTeamMode;
	return (
		<DecisionFlowLayout
			header={{
				title: T.title,
				meta: T.detail,
				facts: blocked
					? undefined
					: [
							{
								label: T.facts.mode,
								value: userTids.length > 1 ? T.facts.enabled : T.facts.disabled,
							},
							{ label: T.facts.controlled, value: userTids.length },
						],
			}}
			title={T.teamsTitle}
		>
			{blocked ? (
				<Notice tone="warning">{blocked}</Notice>
			) : (
				<Stack gap="lg">
					<TeamChoices teams={teams} state={state} />
					<Controls tids={userTids} />
					<Uses />
				</Stack>
			)}
		</DecisionFlowLayout>
	);
};

export default MultiTeamMode;
