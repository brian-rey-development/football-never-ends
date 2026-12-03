import { PLAYER } from "../../../common/constants.ts";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { SectionProps } from "./formState.ts";
import { RandomButton } from "./RandomButton.tsx";
import { TeamOptions } from "./TeamOptions.tsx";

type Team = { tid: number; text: string };

const NameField = ({ p, handleChange, updateP }: SectionProps) => (
	<div className="col-sm-6 mb-3">
		<label className="form-label" htmlFor="customize-player-name">
			{copy.customizePlayer.name}
		</label>
		<div className="input-group">
			<input
				id="customize-player-name"
				type="text"
				className="form-control"
				aria-label={copy.customizePlayer.firstName}
				onChange={handleChange.bind(null, "root", "firstName")}
				value={p.firstName}
			/>
			<input
				type="text"
				className="form-control"
				aria-label={copy.customizePlayer.lastName}
				onChange={handleChange.bind(null, "root", "lastName")}
				value={p.lastName}
			/>
			<RandomButton
				onRandom={async () => {
					const { firstName, lastName } = await toWorker(
						"main",
						"getRandomName",
						p.born.loc,
					);
					updateP((prev) => ({ ...prev, firstName, lastName }));
				}}
			/>
		</div>
	</div>
);

const AgeField = ({ p, godMode, handleChange }: SectionProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-age">
			{copy.terms.age.label}
		</label>
		<input
			id="customize-player-age"
			type="text"
			className="form-control"
			onChange={handleChange.bind(null, "root", "age")}
			value={p.age}
			disabled={!godMode}
		/>
	</div>
);

const TeamField = ({
	p,
	godMode,
	handleChange,
	teams,
}: SectionProps & { teams: Team[] }) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-team">
			{copy.terms.team.label}
		</label>
		<select
			id="customize-player-team"
			className="form-select"
			onChange={handleChange.bind(null, "root", "tid")}
			value={p.tid}
			disabled={!godMode}
		>
			<option value={PLAYER.RETIRED}>{copy.customizePlayer.retired}</option>
			<option value={PLAYER.UNDRAFTED}>
				{copy.customizePlayer.draftProspect}
			</option>
			<option value={PLAYER.FREE_AGENT}>
				{copy.customizePlayer.freeAgent}
			</option>
			<TeamOptions teams={teams} />
		</select>
	</div>
);

const HeightField = ({ p, handleChange }: SectionProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-height">
			{copy.customizePlayer.height}{" "}
			<HelpPopover title={copy.customizePlayer.heightTitle}>
				{copy.customizePlayer.heightHelp}
			</HelpPopover>
		</label>
		<input
			type="text"
			className="form-control"
			id="customize-player-height"
			onChange={handleChange.bind(null, "root", "hgt")}
			value={p.hgt}
		/>
	</div>
);

const WeightField = ({ p, handleChange }: SectionProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-weight">
			{copy.customizePlayer.weight}{" "}
			<HelpPopover title={copy.customizePlayer.weight}>
				{copy.customizePlayer.weightHelp}
			</HelpPopover>
		</label>
		<input
			type="text"
			className="form-control"
			id="customize-player-weight"
			onChange={handleChange.bind(null, "root", "weight")}
			value={p.weight}
		/>
	</div>
);

export const NameFields = (props: SectionProps & { teams: Team[] }) => (
	<>
		<NameField {...props} />
		<AgeField {...props} />
		<TeamField {...props} />
		<HeightField {...props} />
		<WeightField {...props} />
	</>
);
