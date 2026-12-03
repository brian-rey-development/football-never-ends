import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import type { View } from "@fne/contract";
import {
	EntityHeader,
	StatGrid,
	type DetailPair,
	type EntityBrand,
	type StatItem,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { WatchBlock } from "../../components/WatchBlock.tsx";
import { countText } from "../College/model.ts";
import {
	Stars,
	markOf,
	programUrl,
	standingText,
} from "../CollegeProgram/parts.tsx";
import {
	NoteRow,
	abilityItem,
	projectionItem,
	sizePair,
	stylePairs,
} from "../Player/Header.tsx";
import { ReportButton } from "../../components/ScoutingReport.tsx";

const text = copy.collegePlayer.header;

export type Page = View<"collegePlayer">["page"];

const PAIRS = copy.player.header.pairs;

const rolePairs = (page: Page): DetailPair[] => [
	{ label: PAIRS.position, value: page.posName },
	...(page.jerseyNumber
		? [{ label: PAIRS.number, value: page.jerseyNumber }]
		: []),
	...stylePairs(page.profile?.archetype),
	{ label: PAIRS.class, value: page.classLabel },
];

const bioPairs = (page: Page): DetailPair[] => [
	{ label: PAIRS.age, value: page.age },
	sizePair(page.heightInches, page.weight),
	...(page.hometown ? [{ label: PAIRS.hometown, value: page.hometown }] : []),
	{
		label: page.eligible ? PAIRS.draftClass : PAIRS.draftEligible,
		value: page.draftYear,
	},
];

const draftNote = (page: Page) =>
	page.boardRank === undefined
		? standingText(page.standing)
		: fill(text.boardNote, {
				standing: standingText(page.standing),
				rank: page.boardRank,
			});

const draftItem = (page: Page): StatItem => ({
	label: page.eligible ? copy.college.draftClass.title : text.firstDraft,
	value: page.draftYear,
	note: draftNote(page),
});

const statusItem = ({ injury }: Page): StatItem =>
	injury.gamesRemaining > 0
		? {
				label: copy.terms.status.label,
				value: (
					<span className="ds-loss">
						{fill(text.out, {
							games: countText(
								injury.gamesRemaining,
								copy.college.common.units.game,
							),
						})}
					</span>
				),
				note: injury.type,
			}
		: {
				label: copy.terms.status.label,
				value: text.healthy,
				note: text.availableNote,
			};

const recruitItem = (page: Page): StatItem => ({
	label: text.recruitRating,
	value: <Stars count={page.stars} />,
	note: fill(text.recruitNote, { stars: page.stars }),
});

const classItem = (page: Page): StatItem => ({
	label: text.class,
	value: page.classLabel,
	note: page.program.conference,
});

const tilesOf = (page: Page): StatItem[] =>
	page.profile
		? [
				abilityItem(page.profile),
				projectionItem(page.profile),
				draftItem(page),
				statusItem(page),
			]
		: [recruitItem(page), classItem(page), draftItem(page), statusItem(page)];

const Actions = ({ page }: { page: Page }) => (
	<>
		<WatchBlock
			pid={page.pid}
			defaultWatch={page.watch}
			className="ds-btn ds-btn-quiet"
			labeled
		/>
		{page.scoutingReport ? (
			<ReportButton
				state={page.scoutingReport}
				pid={page.pid}
				className="ds-btn"
			/>
		) : null}
	</>
);

const brandOf = ({
	abbrev,
	jersey,
}: Page["program"]): EntityBrand | undefined =>
	jersey
		? {
				colors: jersey,
				mark: { ...markOf(abbrev), color: jersey[0] },
				watermark: abbrev,
			}
		: undefined;

const Context = ({ program }: { program: Page["program"] }) => (
	<>
		<a href={programUrl(program.abbrev)}>{program.name}</a>
		<Text tone="muted">{program.conference}</Text>
	</>
);

export const Header = ({ page, tabs }: { page: Page; tabs?: ReactNode }) => (
	<EntityHeader
		brand={brandOf(page.program)}
		media={
			<div className="ds-portrait">
				<Avatar
					kind="player"
					face={page.face}
					imgURL={page.imgURL}
					colors={page.program.jersey}
					number={page.jerseyNumber}
					program={page.program.abbrev}
				/>
			</div>
		}
		context={<Context program={page.program} />}
		title={page.name}
		facts={[rolePairs(page), bioPairs(page)]}
		extra={<NoteRow pid={page.pid} note={page.note} name={page.name} />}
		actions={<Actions page={page} />}
		summary={<StatGrid items={tilesOf(page)} />}
		tabs={tabs}
	/>
);
