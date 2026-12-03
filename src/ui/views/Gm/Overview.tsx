import type { View } from "@fne/contract";
import {
	EmptyState,
	Grid,
	GridColumn,
	Panel,
	StatGrid,
	Timeline,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { GodModePanel } from "./GodMode.tsx";
import {
	gamesPlayed,
	OCCASION_LABEL,
	weekLabel,
	winRateText,
} from "./labels.ts";

type Props = View<"gm">;
type Quote = Props["overview"]["quotes"][number];

const quoteItem = (quote: Quote) => ({
	key: `${quote.season}-${quote.week}-${quote.text}`,
	when: quote.season,
	content: (
		<>
			<p>“{quote.text}”</p>
			<Text tone="sub">
				{[OCCASION_LABEL[quote.occasion], weekLabel(quote.week)]
					.filter(Boolean)
					.join(", ")}
			</Text>
		</>
	),
});

const QuotesPanel = ({ quotes }: { quotes: Quote[] }) => (
	<Panel title={copy.gm.overview.quotesTitle} span={7}>
		{quotes.length > 0 ? (
			<Timeline
				label={copy.gm.overview.quotesLabel}
				items={quotes.map(quoteItem)}
			/>
		) : (
			<EmptyState>{copy.gm.overview.quotesEmpty}</EmptyState>
		)}
	</Panel>
);

const JobPanel = ({ gm, overview }: Pick<Props, "gm" | "overview">) => (
	<Panel title={copy.gm.overview.jobTitle}>
		<StatGrid
			size="sm"
			columns={3}
			items={[
				{
					label: copy.terms.seasons.label,
					value: overview.job.seasons,
					note:
						gm.tenureStartSeason === undefined
							? undefined
							: fill(copy.gm.header.since, { season: gm.tenureStartSeason }),
				},
				{
					label: copy.terms.games.label,
					value: gamesPlayed(overview.job),
					note: copy.terms.regularSeason.label,
				},
				{
					label: copy.gm.overview.winRate,
					value: winRateText(overview.job) ?? copy.gm.none,
				},
			]}
		/>
	</Panel>
);

export const Overview = (props: Props) => (
	<Grid>
		<QuotesPanel quotes={props.overview.quotes} />
		<GridColumn span={5}>
			<JobPanel gm={props.gm} overview={props.overview} />
			{props.godMode && props.hidden ? (
				<GodModePanel hidden={props.hidden} />
			) : null}
		</GridColumn>
	</Grid>
);
