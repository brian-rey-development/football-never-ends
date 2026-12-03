import { GAME_NAME, TIEBREAKERS } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { getDraftTypeDescription } from "../DraftLottery/index.tsx";
import type { RichValues } from "../../util/richText.tsx";
import type { Key } from "./types.ts";

const DRAFT_TYPES = [
	"nba2019",
	"nba1994",
	"nba1990",
	"nhl2017",
	"nhl2021",
	"mlb2022",
	"randomLotteryFirst3",
	"randomLottery",
	"coinFlip",
	"noLottery",
	"noLotteryReverse",
	"custom",
	"cola",
] as const;

const draftTypeSlots = (): RichValues =>
	Object.fromEntries(
		DRAFT_TYPES.map((type) => [type, getDraftTypeDescription(type)]),
	);

const tiebreakerSlots = (): RichValues => ({
	list: (
		<ul>
			{helpers.keys(TIEBREAKERS).map((key) => (
				<li key={key}>
					<b>{key}</b> - {TIEBREAKERS[key]}
				</li>
			))}
		</ul>
	),
});

export const SLOTS: Readonly<Partial<Record<Key, () => RichValues>>> = {
	draftType: draftTypeSlots,
	tiebreakers: tiebreakerSlots,
	rookiesCanRefuse: () => ({ game: GAME_NAME }),
	difficulty: () => ({ help: copy.settings.difficultyHelp }),
};
