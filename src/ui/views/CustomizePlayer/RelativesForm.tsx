import { useMemo, useState } from "react";
import { Button, Cluster, FormField, Icon, Select, Stack, Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import { groupByUnique } from "../../../common/utils.ts";
import { ActionButton } from "../../components/ActionButton.tsx";
import SelectMultiple from "../../components/SelectMultiple/index.tsx";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import { RatingsStatsPopover } from "../../components/RatingsStatsPopover/index.tsx";
import { useLocal } from "../../util/local.ts";

export type PlayerInfoForName = {
	pid: number;
	firstName: string;
	lastName: string;
	firstSeason: number;
	lastSeason: number;
};

export const formatName = (p: PlayerInfoForName) => {
	let name = p.firstName;
	if (p.lastName) {
		name += ` ${p.lastName}`;
	}

	if (p.firstSeason !== p.lastSeason) {
		name += ` (${p.firstSeason}-${p.lastSeason})`;
	} else {
		name += ` (${p.firstSeason})`;
	}

	return name;
};

const RelativesForm = ({
	handleChange,
	initialPlayers,
	relatives,
}: {
	handleChange: (
		type: string,
		field: string,
		event: {
			target: {
				value: unknown;
			};
		},
	) => void;
	initialPlayers: PlayerInfoForName[];
	relatives: {
		name: string;
		pid: number | string;
		type: string;
	}[];
}) => {
	const { gender, godMode } = useLocal(["gender", "godMode"]);
	const [allPlayersState, setAllPlayersState] = useState<
		"init" | "loading" | "done"
	>("init");
	const [allPlayers, setAllPlayers] = useState<
		PlayerInfoForName[] | undefined
	>();
	const candidateRelatives = allPlayers ?? initialPlayers;

	const playersByPid = useMemo(
		() => groupByUnique(candidateRelatives, "pid"),
		[candidateRelatives],
	);

	const handleRelativesChange = (
		index: number,
		field: "pid" | "type" | "add" | "delete",
		value?: string,
	) => {
		const newRelatives = [...relatives];
		if (field === "delete") {
			newRelatives.splice(index, 1);
		} else if (field === "add") {
			newRelatives.push({
				name: "",
				pid: 0,
				type: "brother",
			});
		} else {
			newRelatives[index] = {
				...newRelatives[index]!,
				[field]: value!,
			};
		}
		handleChange("root", "relatives", {
			target: {
				value: newRelatives,
			},
		});
	};

	return (
		<Stack>
			{relatives.map(({ pid, type }, i) => {
				const pidInt = Number.parseInt(String(pid));

				return (
					<Cluster key={i}>
						<FormField label={copy.customizePlayer.relatives.type}>
							<Select
								onChange={(event) => {
									handleRelativesChange(i, "type", event.target.value);
								}}
								value={type}
								disabled={!godMode}
							>
								<option value="brother">
									{helpers.getRelativeType(gender, "brother")}
								</option>
								<option value="father">
									{helpers.getRelativeType(gender, "father")}
								</option>
								<option value="son">
									{helpers.getRelativeType(gender, "son")}
								</option>
							</Select>
						</FormField>
						<FormField label={copy.terms.player.label}>
							<SelectMultiple
								ariaLabel={copy.terms.player.label}
								value={playersByPid[pid]}
								options={candidateRelatives}
								onChange={(p) => {
									handleRelativesChange(i, "pid", String(p!.pid));
								}}
								getOptionLabel={(p) => formatName(p)}
								getOptionValue={(p) => String(p.pid)}
								disabled={!godMode}
								loading={allPlayersState === "loading"}
								isClearable={false}
							/>
						</FormField>
						<RatingsStatsPopover pid={pidInt} />
						<Button
							variant="quiet"
							onClick={() => {
								handleRelativesChange(i, "delete");
							}}
							title={copy.buttons.delete}
							aria-label={copy.buttons.delete}
							disabled={!godMode}
							reason={copy.terms.unavailable.godMode}
						>
							<Icon name="trash" />
						</Button>
					</Cluster>
				);
			})}
			<Cluster>
				<Button
					onClick={() => {
						handleRelativesChange(-1, "add");
					}}
					disabled={!godMode}
					reason={copy.terms.unavailable.godMode}
				>
					{copy.customizePlayer.add}
				</Button>
				<ActionButton
					processing={allPlayersState === "loading"}
					disabled={allPlayersState === "done" || !godMode}
					reason={
						godMode
							? copy.terms.unavailable.alreadyLoaded
							: copy.terms.unavailable.godMode
					}
					onClick={async () => {
						setAllPlayersState("loading");
						try {
							const newPlayers = await toWorker(
								"main",
								"loadRetiredPlayers",
								undefined,
							);
							setAllPlayers(newPlayers);
							setAllPlayersState("done");
						} catch (error) {
							setAllPlayersState("init");
							throw error;
						}
					}}
					type="button"
					variant="secondary"
				>
					{allPlayersState === "done"
						? copy.customizePlayer.relatives.done
						: copy.customizePlayer.relatives.loadRetired}
				</ActionButton>
			</Cluster>
			<Text tone="sub" as="p">
				{copy.customizePlayer.relatives.loadHint}
			</Text>
		</Stack>
	);
};

export default RelativesForm;
