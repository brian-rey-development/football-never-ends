import { NOT_REAL_POSITIONS, PLAYER } from "../../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { toWorker } from "../../util/toWorker.ts";
import type { SectionProps } from "./formState.ts";
import { useJerseyNumberConflictInfo } from "./useJerseyNumberConflictInfo.ts";

const RANDOM_SHORT_LENGTH = 4;

type PositionProps = SectionProps & { autoPos: string };
type JerseyProps = PositionProps & { tid: number };

const PositionField = ({
	p,
	godMode,
	handleChange,
	autoPos,
}: PositionProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-position">
			{copy.terms.position.label}{" "}
			<HelpPopover title={copy.terms.position.label}>
				<p>{copy.customizePlayer.positionHelpAuto}</p>
				<p>{copy.customizePlayer.positionHelpManual}</p>
			</HelpPopover>
		</label>
		<select
			className="form-select"
			id="customize-player-position"
			onChange={handleChange.bind(null, "root", "pos")}
			value={p.pos ?? "auto"}
			disabled={!godMode && p.tid !== PLAYER.RETIRED}
		>
			<option value="auto">
				{copy.customizePlayer.auto}
				{autoPos !== undefined ? ` (${autoPos})` : null}
			</option>
			{POSITIONS.filter((pos) => !NOT_REAL_POSITIONS.has(pos)).map((pos) => {
				return (
					<option key={pos} value={pos}>
						{pos}
					</option>
				);
			})}
		</select>
	</div>
);

type ConflictInfo = ReturnType<typeof useJerseyNumberConflictInfo>;

const JerseyConflict = ({ info }: { info: NonNullable<ConflictInfo> }) => (
	<span className="form-text text-danger">
		{info.type === "player" ? (
			<>
				{richInline(copy.customizePlayer.conflictsWith, {
					player: (
						<a href={helpers.leagueUrl(["player", info.pid])}>{info.name}</a>
					),
				})}
			</>
		) : info.type === "retiredJerseyNumber" ? (
			copy.customizePlayer.retiredJersey
		) : (
			copy.customizePlayer.conflictsMultiple
		)}
	</span>
);

const RandomJerseyButton = ({
	p,
	tid,
	autoPos,
	handleChange,
}: Omit<JerseyProps, "godMode" | "updateP">) => (
	<button
		className="btn btn-secondary"
		type="button"
		onClick={async (event) => {
			event.preventDefault();

			const jerseyNumber = await toWorker("main", "getRandomJerseyNumber", {
				pid: p.pid,
				tid,
				pos: p.pos ?? autoPos,
			});

			// Ugly, but needed for easy updating in root and stats
			handleChange("root", "jerseyNumber", {
				target: { value: jerseyNumber ?? "" },
			});
		}}
		title={copy.customizePlayer.randomJerseyTip}
	>
		{copy.customizePlayer.random.slice(0, RANDOM_SHORT_LENGTH)}
		<span className="d-inline d-md-none d-lg-inline">
			{copy.customizePlayer.random.slice(RANDOM_SHORT_LENGTH)}
		</span>
	</button>
);

const JerseyField = (props: JerseyProps) => {
	const { p, handleChange } = props;
	let jerseyNumber = helpers.getJerseyNumber(p);
	if (!jerseyNumber) {
		jerseyNumber = "";
	}

	const conflictInfo = useJerseyNumberConflictInfo(
		p.pid,
		props.tid,
		jerseyNumber,
	);

	return (
		<div className="col-6 col-sm-3 mb-3">
			<label className="form-label" htmlFor="customize-player-jersey-number">
				{copy.customizePlayer.jerseyNumber}
			</label>
			<div className="input-group">
				<input
					id="customize-player-jersey-number"
					type="text"
					className="form-control"
					onChange={handleChange.bind(null, "root", "jerseyNumber")}
					value={jerseyNumber}
				/>
				<RandomJerseyButton {...props} />
			</div>
			{conflictInfo ? <JerseyConflict info={conflictInfo} /> : null}
		</div>
	);
};

export const PositionJerseyFields = (props: JerseyProps) => (
	<>
		<PositionField {...props} />
		<JerseyField {...props} />
	</>
);
