import { copy, fill } from "../../../copy.ts";
import { useId } from "react";
import type { Player } from "../../../../common/types/player.ts";
import clsx from "clsx";
import { OverlayTrigger, Popover } from "react-bootstrap";
import { orderBy } from "../../../../common/utils.ts";
import { last } from "@fne/kernel";

const TOP_PLAYERS_SHOWN = 10;

const TopPlayersList = ({ players }: { players: Player[] }) => (
	<ul className="list-unstyled mb-0">
		{orderBy(players, (p) => last(p.ratings).ovr, "desc")
			.slice(0, TOP_PLAYERS_SHOWN)
			.map((p) => {
				const ratings = last(p.ratings);
				return (
					<li key={p.pid}>
						{fill(copy.customizeTeams.topPlayer, {
							name: `${p.firstName} ${p.lastName}`,
							ovr: ratings.ovr,
							pot: ratings.pot,
						})}
					</li>
				);
			})}
	</ul>
);

export const PlayersButton = ({
	players,
	usePlayers,
}: {
	players: Player[];
	usePlayers?: boolean;
}) => {
	const popoverId = useId();

	if (!usePlayers) {
		return null;
	}

	return (
		<OverlayTrigger
			trigger="click"
			placement="auto"
			overlay={
				<Popover id={popoverId}>
					<Popover.Header>{copy.newTeam.topPlayers}</Popover.Header>
					<Popover.Body>
						<TopPlayersList players={players} />
					</Popover.Body>
				</Popover>
			}
			rootClose
		>
			<button
				className="ms-2 btn btn-link p-0 border-0 text-reset"
				title={copy.terms.players.label}
				aria-label={copy.terms.players.label}
				type="button"
			>
				<span className="glyphicon glyphicon-user" />
			</button>
		</OverlayTrigger>
	);
};

export const EditButton = ({ onClick }: { onClick: () => void }) => {
	return (
		<button
			className="ms-2 btn btn-link p-0 border-0 text-reset"
			onClick={onClick}
			title={copy.buttons.edit}
			aria-label={copy.buttons.edit}
			type="button"
		>
			<span className="glyphicon glyphicon-edit" />
		</button>
	);
};

export const DeleteButton = ({
	disabled,
	onClick,
}: {
	disabled?: boolean;
	onClick: () => void;
}) => {
	return (
		<button
			className={clsx(
				"ms-2 btn btn-link p-0 border-0",
				disabled ? undefined : "text-danger",
			)}
			disabled={disabled}
			onClick={onClick}
			title={copy.buttons.delete}
			aria-label={copy.buttons.delete}
			type="button"
		>
			<span className="glyphicon glyphicon-remove" />
		</button>
	);
};
