import { copy } from "../../copy.ts";
import type { View } from "@fne/contract";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EmptyState } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { GraphPage } from "./GraphPage.tsx";
import { StatGraph, type TooltipData } from "./ScatterPlot.tsx";
import type { DropdownOption } from "../../../common/dropdownTypes.ts";
import useDropdownOptions, {
	dropdownOptions,
} from "../../hooks/useDropdownOptions.tsx";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import { getCols } from "../../util/getCols.ts";
import { groupByUnique } from "../../../common/utils.ts";
import type { Col } from "../../components/DataTable/index.tsx";
import clsx from "clsx";
import { addPrefixForStat } from "../../../common/advancedPlayerSearch.ts";
import { getNumericStat } from "../../../common/statValue.ts";
import useRememberedGraphParams from "../../hooks/useRememberedGraphParams.ts";

const getStatsWithLabels = (stats: string[], statType: string) => {
	return getCols(stats.map((stat) => addPrefixForStat(statType, stat)));
};

type GraphPlayer = View<"playerGraphs">["playersX"][number];

// undefined for non-numeric or missing values, like stats from before they were tracked
const getStatFromPlayer = (
	p: GraphPlayer,
	stat: string,
	statType: string,
): number | undefined => {
	if (statType === "ratings") {
		return getNumericStat(p.ratings?.[stat]);
	} else if (statType === "bio") {
		// Keep in sync with getStats("bio")
		if (stat === "age" || stat === "salary" || stat === "draftPosition") {
			return p[stat];
		}
		return 0;
	}

	const value = p.stats[stat];
	if (statType === "gameHighs" && Array.isArray(value)) {
		// Game highs are [value, gid] tuples
		return getNumericStat(value[0]);
	}
	return getNumericStat(value);
};

const getFormattedStat = (value: number, stat: string, statType: string) => {
	if (statType === "bio") {
		if (stat === "salary") {
			return helpers.formatCurrency(value, "M");
		}
		if (stat === "draftPosition") {
			return helpers.ordinal(value);
		}
	}
	if (statType === "bio" || statType === "ratings") {
		return value;
	}
	return helpers.roundStat(value, stat, statType === "totals");
};

const GraphCreation = ({
	minGames,
	players,
	stat,
	statType,
}: {
	players: [GraphPlayer[], GraphPlayer[]];
	stat: [string, string];
	statType: [string, string];
	minGames: number;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const playersYByPid = groupByUnique(players[1], "pid");

	const data: TooltipData<GraphPlayer>[] = [];
	for (const p of players[0]) {
		const gp = getNumericStat(p.stats.gp);
		if (gp !== undefined && gp < minGames) {
			continue;
		}

		const p2 = playersYByPid[p.pid];
		const gp2 = getNumericStat(p2?.stats.gp);
		if (!p2 || (gp2 !== undefined && gp2 < minGames)) {
			continue;
		}

		const x = getStatFromPlayer(p, stat[0], statType[0]);
		const y = getStatFromPlayer(p2, stat[1], statType[1]);

		// Can't plot missing values, and they would break the axis ranges
		if (x === undefined || y === undefined) {
			continue;
		}

		data.push({
			x,
			y,
			row: p,
		});
	}

	if (data.length === 0) {
		return <EmptyState>{copy.playerGraphs.empty}</EmptyState>;
	}

	const titleX = getStatsWithLabels([stat[0]], statType[0])[0]!;
	const titleY = getStatsWithLabels([stat[1]], statType[1])[0]!;
	const descShort: [string, string] = [titleX.title, titleY.title];

	return (
		<StatGraph<GraphPlayer>
			data={data}
			descShort={descShort}
			descLong={[titleX.desc, titleY.desc]}
			getKey={(p) => p.pid}
			getLink={(p) => helpers.leagueUrl(["player", p.pid])}
			getTooltipTitle={(p) => p.name}
			renderTooltip={(value, p, i) => {
				const undraftedOverride =
					statType[i] === "bio" &&
					stat[i] === "draftPosition" &&
					p.draft.round === 0;
				return (
					<div key={i}>
						{undraftedOverride ? (
							copy.playerGraphs.undrafted
						) : (
							<>
								{getFormattedStat(value, stat[i]!, statType[i]!)} {descShort[i]}
							</>
						)}
					</div>
				);
			}}
			isSubject={(row) => row.tid === userTid}
			reverseAxis={[false, false]}
			stat={stat}
			statType={statType}
		/>
	);
};

type AxisState = {
	stat: string;
	statType: string;
	playoffs: string;
	season: number | "career";
};

// For responsive ones, render the last one, which should be the longest
export const OptionDropdown = ({ value }: { value: DropdownOption }) => {
	return (
		<option value={value.key}>
			{Array.isArray(value.label) ? value.label.at(-1)!.text : value.label}
		</option>
	);
};

type UpdateUrlParam = {
	seasonX?: number | "career";
	seasonY?: number | "career";
	statTypeX?: string;
	statTypeY?: string;
	playoffsX?: string;
	playoffsY?: string;
	statX?: string;
	statY?: string;
	minGames?: string;
};

const PickStat = ({
	className,
	axis,
	state,
	updateUrl,
	stats,
}: {
	className?: string;
	axis: "x" | "y";
	state: AxisState;
	updateUrl: (state: UpdateUrlParam) => Promise<void>;
	stats: string[];
}) => {
	const statsXEnriched = getStatsWithLabels(stats, state.statType) as (Col & {
		stat: string;
	})[];
	for (const [row, stat] of Iterator.zip([statsXEnriched, stats], {
		mode: "strict",
	})) {
		row.stat = stat;
	}

	const seasons = useDropdownOptions({ type: "seasons" });
	const statTypes = [
		// Keep in sync with statTypes in playerGraphs.ts
		...dropdownOptions.statTypesAdv,
		{ key: "bio", label: copy.playerGraphs.bio },
	];
	const playoffs = dropdownOptions.playoffsCombined;

	const xyCapital = axis === "x" ? "X" : "Y";

	return (
		<div
			className={clsx("input-group", className)}
			style={{
				maxWidth: 600,
			}}
		>
			<span className="input-group-text">
				{axis}
				<span className="d-none d-sm-inline">{copy.playerGraphs.axis}</span>
			</span>
			<select
				className="form-select"
				value={state.season}
				onChange={(event) =>
					updateUrl({
						[`season${xyCapital}`]:
							event.target.value === "career"
								? "career"
								: Number.parseInt(event.target.value),
					})
				}
				style={{
					maxWidth: 70,
				}}
			>
				<option value="career">{copy.terms.career.label}</option>
				{seasons.map((x) => {
					return <OptionDropdown key={x.key} value={x} />;
				})}
			</select>
			<select
				className="form-select"
				value={state.statType}
				onChange={async (event) => {
					const newStatType = event.target.value;
					const { stat } = await toWorker("main", "getPlayerGraphStat", {
						prev: {
							statType: newStatType,
							stat: state.stat,
						},
					});
					await updateUrl({
						[`stat${xyCapital}`]: stat,
						[`statType${xyCapital}`]: newStatType,
					});
				}}
				style={{
					maxWidth: 130,
				}}
			>
				{statTypes.map((x) => {
					return <OptionDropdown key={x.key} value={x} />;
				})}
			</select>
			<select
				className="form-select"
				value={state.stat}
				onChange={(event) =>
					updateUrl({
						[`stat${xyCapital}`]: event.target.value,
					})
				}
			>
				{statsXEnriched.map((x, i) => {
					return (
						<option key={i} value={x.stat} title={x.desc}>
							{x.title}
							{x.desc !== undefined ? ` (${x.desc})` : null}
						</option>
					);
				})}
			</select>
			<select
				className="form-select"
				value={state.playoffs}
				onChange={(event) =>
					updateUrl({ [`playoffs${xyCapital}`]: event.target.value })
				}
				style={{
					maxWidth: 130,
				}}
			>
				{playoffs
					.filter((x) => {
						if (x.key === "regularSeason") {
							// Regular season always exists
							return true;
						}
						if (state.statType === "bio" || state.statType === "ratings") {
							// No playoff version of these stats
							return false;
						}
						return x;
					})
					.map((x) => {
						return <OptionDropdown key={x.key} value={x} />;
					})}
			</select>
			<button
				className="btn btn-secondary"
				onClick={async () => {
					const { stat, statType } = await toWorker(
						"main",
						"getPlayerGraphStat",
						{},
					);

					await updateUrl({
						[`stat${xyCapital}`]: stat,
						[`statType${xyCapital}`]: statType,
					});
				}}
			>
				<span className="d-none d-sm-inline">
					{copy.playerGraphs.randomStat}
				</span>
				<span className="d-sm-none">{copy.playerGraphs.randomStatShort}</span>
			</button>
		</div>
	);
};

const PlayerGraphs = ({
	playoffsX,
	playoffsY,
	seasonX,
	seasonY,
	statTypeX,
	statTypeY,
	playersX,
	playersY,
	statsX,
	statsY,
	statX,
	statY,
	minGames,
}: View<"playerGraphs">) => {
	useTitleBar({
		title: copy.playerGraphs.pageTitle,
		hideBar: true,
	});

	const updateUrl = async (toUpdate: UpdateUrlParam) => {
		const url = helpers.leagueUrl([
			"player_graphs",
			toUpdate.seasonX ?? seasonX,
			toUpdate.statTypeX ?? statTypeX,
			toUpdate.playoffsX ?? playoffsX,
			toUpdate.statX ?? statX,
			toUpdate.seasonY ?? seasonY,
			toUpdate.statTypeY ?? statTypeY,
			toUpdate.playoffsY ?? playoffsY,
			toUpdate.statY ?? statY,
			`${toUpdate.minGames ?? minGames}g`,
		]);

		await realtimeUpdate([], url, undefined, true);
	};

	// Season is not remembered, so it defaults to the current season
	useRememberedGraphParams({
		page: "playerGraphs",
		current: {
			statTypeX,
			statTypeY,
			playoffsX,
			playoffsY,
			statX,
			statY,
			minGames,
		},
		isBareUrl: location.pathname.endsWith("/player_graphs"),
		updateUrl: () => updateUrl({}),
	});

	let minGamesInteger = Number.parseInt(minGames);
	let minGamesError = false;
	if (Number.isNaN(minGamesInteger)) {
		minGamesInteger = 0;
		minGamesError = true;
	}

	const body = (
		<>
			<div className="d-flex gap-3 align-items-start mb-3 flex-wrap">
				<div>
					<PickStat
						className="mb-3"
						axis="x"
						stats={statsX}
						state={{
							season: seasonX,
							statType: statTypeX,
							playoffs: playoffsX,
							stat: statX,
						}}
						updateUrl={updateUrl}
					/>
					<PickStat
						axis="y"
						stats={statsY}
						state={{
							season: seasonY,
							statType: statTypeY,
							playoffs: playoffsY,
							stat: statY,
						}}
						updateUrl={updateUrl}
					/>
				</div>
				<div className="d-flex d-lg-block">
					<button
						className="btn btn-secondary me-3 me-lg-0 mb-lg-3"
						onClick={() => {
							updateUrl({
								seasonX: seasonY,
								seasonY: seasonX,
								statTypeX: statTypeY,
								statTypeY: statTypeX,
								playoffsX: playoffsY,
								playoffsY: playoffsX,
								statX: statY,
								statY: statX,
							});
						}}
					>
						{copy.playerGraphs.swap}
						<span className="d-none d-sm-inline">
							{copy.playerGraphs.swapSuffix}
						</span>
					</button>
					<div
						className="input-group"
						style={{
							width: "unset",
						}}
					>
						<span className="input-group-text">
							{copy.playerGraphs.minGames}
						</span>
						<input
							type="text"
							className={clsx(
								"form-control",
								minGamesError ? "is-invalid" : undefined,
							)}
							onChange={(event) => {
								updateUrl({
									minGames: event.target.value,
								});
							}}
							value={minGames}
							inputMode="numeric"
							style={{
								maxWidth: 70,
							}}
						/>
					</div>
				</div>
			</div>
			<div>
				<GraphCreation
					players={[playersX, playersY]}
					stat={[statX, statY]}
					statType={[statTypeX, statTypeY]}
					minGames={minGamesInteger}
				/>
			</div>
		</>
	);

	return (
		<GraphPage
			title={copy.playerGraphs.title}
			details={copy.playerGraphs.details}
		>
			{body}
		</GraphPage>
	);
};

export default PlayerGraphs;
