import { copy } from "../../copy.ts";
import { EmptyState, Heatmap, Page, Panel, type HeatCell } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import {
	pctText,
	shareDomain,
	teamRows,
	type ContinuityView,
	type TeamRow,
} from "./model.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";

const cellOf =
	(rows: TeamRow[], seasons: number[]) =>
	(rowKey: string, colKey: string): HeatCell | undefined => {
		const value = rows.find((row) => row.abbrev === rowKey)?.values[
			seasons.indexOf(Number(colKey))
		];
		return value === undefined ? undefined : { value, text: pctText(value) };
	};

// How much of each team's playing time went to players it already had the season before
const RosterContinuity = (view: ContinuityView) => {
	useTitleBar({
		title: copy.rosterContinuity.pageTitle,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	const { season } = useLocal(["season"]);
	const rows = teamRows(view);
	const seasons = Array.from(
		{ length: rows[0]?.values.length ?? 0 },
		(_, i) => season - i,
	);
	return (
		<Page>
			<FrivolityHeader
				title={copy.rosterContinuity.title}
				details={[copy.rosterContinuity.details]}
			/>
			<Panel title={copy.terms.teams.label} sub={copy.rosterContinuity.meta}>
				{rows.length === 0 ? (
					<EmptyState>{copy.rosterContinuity.empty}</EmptyState>
				) : (
					<Heatmap
						label={copy.rosterContinuity.label}
						rows={rows.map((row) => ({
							key: row.abbrev,
							subject: row.abbrev === view.userAbbrev,
							label: (
								<a href={helpers.leagueUrl(["team_history", row.abbrev])}>
									{row.abbrev}
								</a>
							),
						}))}
						cols={seasons.map((s) => ({ key: String(s), label: String(s) }))}
						cell={cellOf(rows, seasons)}
						scale={{ kind: "sequential", domain: shareDomain(rows) }}
						format={pctText}
						legend={copy.rosterContinuity.legend}
					/>
				)}
			</Panel>
		</Page>
	);
};

export default RosterContinuity;
