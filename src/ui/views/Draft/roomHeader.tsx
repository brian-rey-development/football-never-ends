import type { ReactNode } from "react";
import {
	TeamMark,
	teamAccentVars,
	type LayoutHeader,
	type PairRows,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { DraftTabs, type DraftPage } from "./DraftTabs.tsx";

type RoomHeader = {
	page: DraftPage;
	// The team the page is about, the user's own unless a selector picked another
	tid?: number;
	season?: number;
	facts?: PairRows;
	actions?: ReactNode;
};

const contextOf = (team: string, season: number | undefined) =>
	season === undefined ? team : fill(copy.draft.room.context, { team, season });

// Every page of the draft room opens with the same compact header, the team and the draft it is about, and one row of tabs under it, so moving between the board, the picks and the order never looks like leaving the room
export const useRoomHeader = ({
	page,
	tid,
	season,
	facts,
	actions,
}: RoomHeader): LayoutHeader => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const info = teamInfoCache[tid ?? userTid];
	const team = info ? `${info.region} ${info.name}` : "";
	return {
		title: copy.draft.room.title,
		context: contextOf(team, season),
		media: <TeamMark team={markOfInfo(info)} size="lg" />,
		facts,
		actions,
		tabs: <DraftTabs value={page} />,
		accent: teamAccentVars(info?.colors ?? []),
	};
};
