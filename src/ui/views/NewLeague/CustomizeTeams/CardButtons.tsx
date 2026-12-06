import { Button, Icon, Popover, Stack, type IconName } from "@fne/ui";
import { last } from "@fne/kernel";
import { copy, fill } from "../../../copy.ts";
import type { Player } from "../../../../common/types/player.ts";
import { orderBy } from "../../../../common/utils.ts";

const TOP_PLAYERS_SHOWN = 10;

const TopPlayersList = ({ players }: { players: Player[] }) => (
	<Stack gap="xs">
		{orderBy(players, (p) => last(p.ratings).ovr, "desc")
			.slice(0, TOP_PLAYERS_SHOWN)
			.map((p) => {
				const ratings = last(p.ratings);
				return (
					<span key={p.pid}>
						{fill(copy.customizeTeams.topPlayer, {
							name: `${p.firstName} ${p.lastName}`,
							ovr: ratings.ovr,
							pot: ratings.pot,
						})}
					</span>
				);
			})}
	</Stack>
);

export const PlayersButton = ({
	name,
	players,
	usePlayers,
}: {
	name: string;
	players: Player[];
	usePlayers?: boolean;
}) =>
	usePlayers ? (
		<Popover
			label={fill(copy.customizeTeams.topPlayersOf, { name })}
			title={copy.newTeam.topPlayers}
			trigger={copy.terms.players.label}
		>
			<TopPlayersList players={players} />
		</Popover>
	) : null;

export const IconAction = ({
	icon,
	label,
	disabled,
	onClick,
}: {
	icon: IconName;
	label: string;
	disabled?: boolean;
	onClick: () => void;
}) => (
	<Button
		variant="quiet"
		title={label}
		aria-label={label}
		disabled={disabled}
		onClick={onClick}
	>
		<Icon name={icon} />
	</Button>
);

export const EditButton = ({
	name,
	onClick,
}: {
	name: string;
	onClick: () => void;
}) => (
	<IconAction
		icon="edit"
		label={fill(copy.customizeTeams.editNamed, { name })}
		onClick={onClick}
	/>
);

export const DeleteButton = ({
	name,
	disabled,
	onClick,
}: {
	name: string;
	disabled?: boolean;
	onClick: () => void;
}) => (
	<IconAction
		icon="trash"
		label={fill(copy.customizeTeams.deleteNamed, { name })}
		disabled={disabled}
		onClick={onClick}
	/>
);
