import clsx from "clsx";
import { useCallback, useEffect, useState } from "react";
import { Cluster, Stack, Text, TextLink } from "@fne/ui";
import { RatingsStats, type PopoverRatings } from "./RatingsStats.tsx";
import { WatchBlock } from "../WatchBlock.tsx";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import { ResponsivePopover } from "../ResponsivePopover.tsx";
import { TeamAbbrevLink } from "../TeamAbbrevLink.tsx";
import { crossTabEmitter } from "../../util/crossTabEmitter.ts";
import { copy, fill } from "../../copy.ts";

const NOTE_MAX_HEIGHT = "7em";
const POPOVER_MIN_WIDTH = 250;

const PlayerNote = ({ note }: { note: string }) => (
	<div style={{ maxHeight: NOTE_MAX_HEIGHT, overflowY: "auto" }}>{note}</div>
);

const Icon = ({ onClick, watch }: { onClick?: () => void; watch: number }) => {
	return (
		<button
			type="button"
			className={clsx(
				"icon-button glyphicon glyphicon-stats watch",
				watch === 0 ? undefined : `watch-active-${watch}`,
			)}
			data-no-row-highlight="true"
			title={copy.ratingsStats.viewTitle}
			aria-label={copy.ratingsStats.viewTitle}
			onClick={onClick}
		/>
	);
};

type Props = {
	// "default" means this is the default of an uncontrolled value, similar to defaultValue in React
	// undefined means "we don't know the watch value, so get it on initial load"
	defaultWatch?: number;
	disableNameLink?: boolean;
	pid: number;
	season?: number;
};

export const RatingsStatsPopover = ({
	defaultWatch,
	disableNameLink,
	pid,
	season,
}: Props) => {
	const [loadingData, setLoadingData] = useState<boolean>(false);
	const [player, setPlayer] = useState<{
		abbrev?: string;
		tid?: number;
		age?: number;
		jerseyNumber?: string;
		name?: string;
		ratings?: PopoverRatings;
		stats?: { keyStats?: string };
		pid: number;
		type?: "career" | "current" | "draft" | number;
		note?: string;
	}>({
		pid,
	});

	const [watch, setWatch] = useState(defaultWatch ?? 0);
	useEffect(() => {
		let cancelled = false;

		if (defaultWatch === undefined) {
			// Need to fetch initial value
			(async () => {
				const newLocalWatch = await toWorker("main", "getPlayerWatch", pid);

				// Ignore the result if pid changed while waiting for it
				if (!cancelled) {
					setWatch(newLocalWatch);
				}
			})();
		} else {
			// This happens when switching to a new pid but defaultWatch is supplied
			setWatch(defaultWatch);
		}

		// Need to listen for bulk action updates
		const unbind = crossTabEmitter.on("updateWatch", (watchByPid) => {
			const newWatch = watchByPid[pid];
			if (newWatch !== undefined) {
				setWatch(newWatch);
			}
		});
		return () => {
			cancelled = true;
			unbind();
		};
	}, [defaultWatch, pid]);

	// Object.is to handle NaN
	if (!Object.is(player.pid, pid)) {
		setLoadingData(false);
		setPlayer({
			pid,
		});
	}

	const loadData = useCallback(async () => {
		const p = await toWorker("main", "ratingsStatsPopoverInfo", {
			pid,
			season,
		});
		setPlayer({
			abbrev: p.abbrev,
			tid: p.tid,
			age: p.age,
			jerseyNumber: p.jerseyNumber,
			name: p.name,
			ratings: p.ratings,
			stats: p.stats,
			pid,
			type: p.type,
			note: p.note,
		});
		setLoadingData(false);
	}, [pid, season]);

	const toggle = useCallback(() => {
		if (!loadingData) {
			loadData();
			setLoadingData(true);
		}
	}, [loadData, loadingData]);

	const { abbrev, tid, age, jerseyNumber, name, ratings, stats, type, note } =
		player;

	let nameBlock = null;
	if (name) {
		nameBlock = (
			<Cluster gap="xs">
				{jerseyNumber ? <Text tone="muted">{jerseyNumber}</Text> : null}
				{disableNameLink ? (
					<b>{name}</b>
				) : (
					<b>
						<TextLink href={helpers.leagueUrl(["player", pid])}>
							{name}
						</TextLink>
					</b>
				)}
				{ratings !== undefined ? <span>{ratings.pos}</span> : null}
				<TeamAbbrevLink
					tid={tid}
					abbrev={abbrev}
					season={ratings ? ratings.season : undefined}
				/>
				{age !== undefined ? (
					<span>{fill(copy.ratingsStats.age, { age })}</span>
				) : null}
				<WatchBlock
					pid={pid}
					watch={watch}
					onChange={(newWatch) => {
						// Update locally even though we'll get a crossTabEmitter event too, both for responsiveness and so it works in exhibition games
						setWatch(newWatch);
					}}
				/>
			</Cluster>
		);
	}

	const id = `ratings-stats-popover-${player.pid}`;

	const modalHeader = nameBlock;
	const details = (
		<Stack gap="sm">
			<RatingsStats ratings={ratings} stats={stats} type={type} />
			{note ? <PlayerNote note={note} /> : null}
		</Stack>
	);

	const popoverContent = (
		<div style={{ minWidth: POPOVER_MIN_WIDTH }}>
			<Stack gap="sm">
				{nameBlock}
				{details}
			</Stack>
		</div>
	);
	const modalBody = details;

	const renderTarget = ({ onClick }: { onClick?: () => void }) => (
		<Icon onClick={onClick} watch={watch} />
	);

	return (
		<ResponsivePopover
			id={id}
			modalHeader={modalHeader}
			modalBody={modalBody}
			popoverContent={popoverContent}
			renderTarget={renderTarget}
			toggle={toggle}
		/>
	);
};
