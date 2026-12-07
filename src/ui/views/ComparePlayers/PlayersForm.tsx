import { Button, FieldRow, Icon, InfoTip, Select, Stack } from "@fne/ui";
import type { View } from "@fne/contract";
import { copy } from "../../copy.ts";
import SelectMultiple from "../../components/SelectMultiple/index.tsx";
import { ActionButton } from "../../components/ActionButton.tsx";
import { formatName } from "../CustomizePlayer/RelativesForm.tsx";
import type { DropdownOption } from "../../../common/dropdownTypes.ts";
import { pickOptions } from "../../util/pickOptions.ts";
import {
	MIN_PLAYERS,
	replaceAt,
	seasonsOf,
	seasonTypeOf,
	withPlayer,
	withSeason,
	type PlayerInfo,
} from "./form.ts";
import { usePlayersForm } from "./usePlayersForm.ts";

type Form = ReturnType<typeof usePlayersForm>;

// A responsive label comes as several lengths, and the first is the shortest
const labelOf = (option: DropdownOption) =>
	Array.isArray(option.label) ? option.label[0]!.text : option.label;

const CAREER = "career";

const PlayerRow = ({ form, i }: { form: Form; i: number }) => {
	const info = form.infos[i]!;
	return (
		<FieldRow>
			<SelectMultiple
				value={info.p}
				options={form.available}
				onChange={(p) => p && form.update((all) => withPlayer(all, i, p))}
				getOptionLabel={formatName}
				getOptionValue={(p) => String(p.pid)}
				loading={form.loadState === "loading"}
				isClearable={false}
			/>
			<Select
				aria-label={copy.terms.season.label}
				value={info.season}
				onChange={(event) =>
					form.update((all) =>
						withSeason(
							all,
							i,
							event.target.value === CAREER
								? CAREER
								: Number.parseInt(event.target.value),
						),
					)
				}
			>
				<option value={CAREER}>{copy.terms.career.label}</option>
				{seasonsOf(info.p).map((season) => (
					<option key={season} value={season}>
						{season}
					</option>
				))}
			</Select>
			<Select
				aria-label={copy.comparePlayers.form.games}
				value={info.playoffs}
				onChange={(event) => {
					const playoffs = seasonTypeOf(event.target.value);
					if (playoffs) {
						form.update((all) => replaceAt(all, i, { playoffs }));
					}
				}}
			>
				{pickOptions.playoffsCombined.map((option) => (
					<option key={option.key} value={option.key}>
						{labelOf(option)}
					</option>
				))}
			</Select>
			<Button
				variant="quiet"
				title={copy.comparePlayers.form.delete}
				aria-label={copy.comparePlayers.form.delete}
				disabled={form.infos.length <= MIN_PLAYERS}
				reason={copy.comparePlayers.unavailable.minPlayers}
				onClick={() => form.update((all) => all.filter((_, j) => j !== i))}
			>
				<Icon name="close" />
			</Button>
		</FieldRow>
	);
};

const MorePlayers = ({ form }: { form: Form }) => (
	<FieldRow>
		<span>
			<Button onClick={form.add}>{copy.comparePlayers.form.add}</Button>{" "}
			<ActionButton
				processing={form.loadState === "loading"}
				disabled={form.loadState === "done"}
				reason={copy.terms.unavailable.alreadyLoaded}
				onClick={form.loadRetired}
				type="button"
				variant="secondary"
			>
				{form.loadState === "done"
					? copy.comparePlayers.form.done
					: copy.comparePlayers.form.loadRetired}
			</ActionButton>
		</span>
		<InfoTip
			label={copy.comparePlayers.form.loadRetired}
			tip={copy.comparePlayers.form.retiredHelp.join(" ")}
		/>
	</FieldRow>
);

const PlayersForm = ({
	onSubmit,
	...props
}: Pick<View<"comparePlayers">, "initialAvailablePlayers" | "players"> & {
	onSubmit: (playerInfos: PlayerInfo[]) => void;
}) => {
	const form = usePlayersForm(props);
	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit(form.infos);
			}}
		>
			<Stack gap="sm">
				{form.infos.map((_, i) => (
					<PlayerRow key={i} form={form} i={i} />
				))}
				<MorePlayers form={form} />
				<span>
					<Button type="submit" variant="primary">
						{copy.comparePlayers.form.update}
					</Button>
				</span>
			</Stack>
		</form>
	);
};

export default PlayersForm;
