import { useState } from "react";
import type { View } from "@fne/contract";
import { EntityHeader, Page, Segmented, TeamMark, Text } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
import { Capital } from "./Capital.tsx";
import { ReferencesContext } from "./columns.tsx";
import { Mock } from "./Mock.tsx";
import { Room } from "./Room.tsx";

type Mode = "board" | "mock";

const MODES: { id: Mode; label: string }[] = [
	{ id: "board", label: copy.draftBoard.views.board },
	{ id: "mock", label: copy.draftBoard.views.mock },
];

const factsOf = (props: View<"draftBoard">) => [
	{
		label: copy.draftBoard.stageLabel,
		value: copy.draftBoard.stage[props.stage],
	},
];

const Header = ({
	props,
	mode,
	setMode,
}: {
	props: View<"draftBoard">;
	mode: Mode;
	setMode: (mode: Mode) => void;
}) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const info = teamInfoCache[userTid];
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(info)} size="xl" />}
			context={
				<>
					{info ? <span>{`${info.region} ${info.name}`}</span> : null}
					<Text tone="muted">
						{fill(copy.draft.seasonDraft, { season: props.draftYear })}
					</Text>
				</>
			}
			title={copy.draftBoard.pageTitle}
			facts={factsOf(props)}
			details={props.inCollege ? [copy.draftBoard.inCollege] : undefined}
			actions={
				<Segmented
					label={copy.draftBoard.views.label}
					items={MODES}
					value={mode}
					onChange={setMode}
				/>
			}
			tabs={<DraftTabs value="draft_board" />}
		/>
	);
};

// The user's own ranking of the coming draft class in tiers beside the whole class, and a mock draft that plays the board against the other teams
const DraftBoard = (props: View<"draftBoard">) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	useTitleBar({ title: copy.draftBoard.pageTitle, hideBar: true });
	const [mode, setMode] = useState<Mode>("board");
	return (
		<Page accent={teamAccentVars(teamInfoCache[userTid]?.colors ?? [])}>
			<Header props={props} mode={mode} setMode={setMode} />
			<Capital slots={props.userSlots} draftYear={props.draftYear} />
			<ReferencesContext value={props.references}>
				{mode === "board" ? (
					<Room props={props} />
				) : (
					<Mock mock={props.mock} draftYear={props.draftYear} />
				)}
			</ReferencesContext>
		</Page>
	);
};

export default DraftBoard;
