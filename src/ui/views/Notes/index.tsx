import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	FilterBar,
	SearchField,
	Tabs,
	TextLink,
	useViewState,
	type Option,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { navigateLeague } from "../../util/links.ts";
import { richInline } from "../../util/richText.tsx";
import {
	DraftPickNotes,
	GameNotes,
	PlayerNotes,
	TeamNotes,
} from "./panels.tsx";

type Props = View<"notes">;
type NoteType = Props["type"];

const NOTE_TYPES: Option<NoteType>[] = [
	{ id: "draftPick", label: copy.notes.tabs.draftPick },
	{ id: "game", label: copy.notes.tabs.game },
	{ id: "player", label: copy.terms.players.label },
	{ id: "teamSeason", label: copy.terms.teams.label },
];

const infoOf = (type: NoteType) => {
	switch (type) {
		case "draftPick":
			return richInline(copy.notes.infoDraftPick, {
				link: (
					<TextLink href={helpers.leagueUrl(["draft_picks"])}>
						{copy.notes.draftPicksLink}
					</TextLink>
				),
			});
		case "game":
			return richInline(copy.notes.infoGame, {
				link: (
					<TextLink href={helpers.leagueUrl(["game_log"])}>
						{copy.notes.boxScoreLink}
					</TextLink>
				),
			});
		case "player":
			return copy.notes.infoPlayer;
		case "teamSeason":
			return richInline(copy.notes.infoTeamSeason, {
				link: (
					<TextLink href={helpers.leagueUrl(["roster"])}>
						{copy.notes.rosterLink}
					</TextLink>
				),
			});
	}
};

const Body = (props: Props & { query: string }) => {
	switch (props.type) {
		case "draftPick":
			return <DraftPickNotes {...props} />;
		case "game":
			return <GameNotes {...props} />;
		case "player":
			return <PlayerNotes {...props} />;
		case "teamSeason":
			return <TeamNotes {...props} />;
	}
};

const Notes = (props: Props) => {
	const [query, setQuery] = useViewState("query", "");
	return (
		<ExplorerLayout
			header={{
				title: copy.notes.title,
				meta: infoOf(props.type),
				tabs: (
					<Tabs
						label={copy.notes.noteType}
						items={NOTE_TYPES}
						value={props.type}
						onChange={(type) => navigateLeague(["notes", type])}
					/>
				),
			}}
			filters={
				<FilterBar
					search={
						<SearchField
							value={query}
							onChange={setQuery}
							label={copy.notes.search.label}
							placeholder={copy.notes.search.placeholder}
						/>
					}
				/>
			}
		>
			<Body {...props} query={query} />
		</ExplorerLayout>
	);
};

export default Notes;
