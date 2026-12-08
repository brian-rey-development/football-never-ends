import { last } from "@fne/kernel";
import { SidePair, Tape, WatchCard, WatchList } from "@fne/ui";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import type { Player } from "../../../common/types/player.ts";
import { PlayerPicture } from "../../components/domain/avatar/PlayerPicture.tsx";
import { copy, fill } from "../../copy.ts";
import { playersToWatch, unitRatings } from "./matchup.ts";

type Side = { t: ExhibitionTeam | undefined; healed: boolean };

const jerseyOf = (p: Player) =>
	String(p.stats.at(-1)?.jerseyNumber ?? p.jerseyNumber ?? "");

const Watched = ({ t, p }: { t: ExhibitionTeam; p: Player }) => (
	<WatchCard
		face={
			<PlayerPicture
				face={p.face}
				imgURL={p.imgURL}
				colors={t.colors}
				number={jerseyOf(p)}
			/>
		}
		line={fill(copy.exhibition.watchLine, {
			number: jerseyOf(p),
			pos: last(p.ratings).pos,
		})}
		name={`${p.firstName} ${p.lastName}`}
		ovr={last(p.ratings).ovr}
	/>
);

const Watch = ({ t, healed }: Side) => (
	<WatchList
		title={fill(copy.exhibition.watch, { team: t?.name ?? "" })}
		color={t?.colors?.[0]}
	>
		{t
			? playersToWatch(t.players, healed).map((p) => (
					<Watched key={p.pid} t={t} p={p} />
				))
			: null}
	</WatchList>
);

const tapeRows = (left: Side, right: Side) => {
	const units = (side: Side) => unitRatings(side.t?.players ?? [], side.healed);
	const theirs = units(right);
	return units(left).map(({ id, ovr }, i) => ({
		label: copy.exhibition.units[id],
		left: ovr,
		right: theirs[i]?.ovr,
	}));
};

// The two sides unit against unit, then the men who will decide it
export const Introductions = ({
	left,
	right,
	healed,
}: {
	left: ExhibitionTeam | undefined;
	right: ExhibitionTeam | undefined;
	healed: boolean;
}) => (
	<>
		<Tape
			title={copy.exhibition.tape}
			colors={[left?.colors?.[0], right?.colors?.[0]]}
			rows={tapeRows({ t: left, healed }, { t: right, healed })}
		/>
		<SidePair>
			<Watch t={left} healed={healed} />
			<Watch t={right} healed={healed} />
		</SidePair>
	</>
);
