import { useRef, type ReactNode } from "react";
import {
	Button,
	Checkbox,
	FormGrid,
	Grid,
	Page,
	PageHeader,
	Panel,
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

const TEAM_COLUMNS = 4;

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

const statusOf = (numControlled: number): ReactNode => {
	const text = copy.multiTeamMode;
	if (numControlled === 1) {
		return richInline(text.statusDisabled, {
			label: <Text tone="worse">{text.disabledLabel}</Text>,
		});
	}
	if (numControlled > 1) {
		return richInline(text.statusEnabled, {
			label: <Text tone="better">{text.enabledLabel}</Text>,
		});
	}
	return richInline(text.statusError, {
		label: <Text tone="worse">{text.errorLabel}</Text>,
	});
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

const MultiTeamMode = ({ teams }: View<"multiTeamMode">) => {
	const { godMode, phase, userTid, userTids } = useLocal([
		"godMode",
		"phase",
		"userTid",
		"userTids",
	]);
	const { setTids, selectAll, disable } = useMultiTeamState({
		userTid,
		userTids,
	});

	const blocked = blockedReason(godMode, phase);
	if (blocked) {
		return (
			<Page>
				<PageHeader title={copy.multiTeamMode.title} meta={blocked} />
			</Page>
		);
	}

	const toggle = (tid: number, checked: boolean) =>
		setTids(
			checked ? [...userTids, tid] : userTids.filter((other) => other !== tid),
		);

	return (
		<Page>
			<PageHeader
				title={copy.multiTeamMode.title}
				meta={copy.multiTeamMode.detail}
			/>
			<Grid>
				<Panel
					span={8}
					title={copy.multiTeamMode.teamsTitle}
					actions={
						<>
							<Button onClick={() => selectAll(teams.map((t) => t.tid))}>
								{copy.multiTeamMode.selectAll}
							</Button>
							{userTids.length > 1 ? (
								<Button variant="danger" onClick={disable}>
									{copy.multiTeamMode.disable}
								</Button>
							) : null}
						</>
					}
				>
					<Stack>
						<p>{statusOf(userTids.length)}</p>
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
				</Panel>
				<Panel span={4} title={copy.multiTeamMode.usesTitle}>
					<ul>
						<li>{copy.multiTeamMode.reasons.control}</li>
						<li>{copy.multiTeamMode.reasons.local}</li>
						<li>{copy.multiTeamMode.reasons.online}</li>
					</ul>
				</Panel>
				<Panel
					span={12}
					title={copy.multiTeamMode.controlsTitle}
					actions={
						<Button
							onClick={async () => {
								await toWorker("main", "autoSortRoster", { tids: userTids });
							}}
						>
							{copy.multiTeamMode.autoSort}
						</Button>
					}
				>
					<p>{copy.multiTeamMode.controlsIntro}</p>
				</Panel>
			</Grid>
		</Page>
	);
};

export default MultiTeamMode;
