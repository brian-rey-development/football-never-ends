import {
	Pairs,
	Panel,
	SectionHeading,
	recordText,
	type DetailPair,
} from "@fne/ui";
import { helpers as commonHelpers } from "../../../common/helpers.ts";
import { copy, fill } from "../../copy.ts";
import {
	clinchText,
	raceBubble,
	type Race,
	type RaceRow,
	type StandingsTeam,
	type StandingsView,
} from "./model.ts";

type Props = {
	races: Race[];
	view: StandingsView;
	own: StandingsTeam | undefined;
};

const record = (t: StandingsTeam, ties: boolean) =>
	recordText(
		t.seasonAttrs.won,
		t.seasonAttrs.lost,
		ties ? t.seasonAttrs.tied : 0,
	);

const teamValue = (row: RaceRow, view: StandingsView, note?: string) =>
	fill(copy.standings.picture.team, {
		team: `${row.team.seasonAttrs.region} ${row.team.seasonAttrs.name}`,
		detail: [record(row.team, view.ties), note].filter(Boolean).join(", "),
	});

const behind = (row: RaceRow) =>
	row.back ? fill(copy.standings.picture.behind, { gb: row.back }) : undefined;

const yourSeed = (row: RaceRow | undefined) => {
	if (!row || row.group === "hunt") {
		return row?.back
			? fill(copy.standings.picture.outBy, { gb: row.back })
			: copy.standings.picture.out;
	}
	return [commonHelpers.ordinal(row.seed), clinchText(row.team)]
		.filter(Boolean)
		.join(", ");
};

const pairsOf = (race: Race, { view, own }: Omit<Props, "races">) => {
	const bubble = raceBubble(race, view, own);
	const pairs: (DetailPair | undefined)[] = [
		bubble.includesYou
			? {
					label: copy.standings.picture.yourSeed,
					value: yourSeed(bubble.yours),
				}
			: undefined,
		bubble.lastIn
			? {
					label: copy.standings.picture.lastIn,
					value: teamValue(bubble.lastIn, view),
				}
			: undefined,
		bubble.firstOut
			? {
					label: copy.standings.picture.firstOut,
					value: teamValue(bubble.firstOut, view, behind(bubble.firstOut)),
				}
			: undefined,
	];
	return pairs.filter((pair) => pair !== undefined);
};

// The races a division table cannot show, boiled down to the playoff line: where the user stands against it and who sits either side
export const PlayoffPicture = (props: Props) => (
	<Panel title={copy.standings.playoffPicture}>
		{props.races.map((race) => (
			<div key={race.key}>
				{props.races.length > 1 ? (
					<SectionHeading>{race.title}</SectionHeading>
				) : null}
				<Pairs rows={pairsOf(race, props)} />
			</div>
		))}
	</Panel>
);
