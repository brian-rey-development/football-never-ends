import type { ReactNode } from "react";
import type { ToneName } from "./MatchParts.tsx";

export type LaneTile = {
	key: string;
	tone: ToneName;
	title: string;
	value: ReactNode;
	sub: ReactNode;
};

const LaneTiles = ({ tiles }: { tiles: readonly LaneTile[] }) => (
	<div className="mc-lanetiles">
		{tiles.map((tile) => (
			<div key={tile.key} className={`tile ${tile.tone}`} title={tile.title}>
				<b>{tile.value}</b>
				<small>{tile.sub}</small>
			</div>
		))}
	</div>
);

type LaneBacks = { quarterback: ReactNode; runningBack: ReactNode };

type LaneMapProps = {
	tiles: readonly LaneTile[];
	line: readonly string[];
	backs: LaneBacks;
	children?: ReactNode;
};

// The running lanes as a row of tiles above the offensive line, each toned by yards per carry. The backfield labels sit under the line, and the key that explains the tones goes in as children
export const LaneMap = ({ tiles, line, backs, children }: LaneMapProps) => (
	<div className="mc-lanemap">
		<LaneTiles tiles={tiles} />
		<div className="mc-oline" aria-hidden>
			{line.map((position, i) => (
				<span key={i}>{position}</span>
			))}
		</div>
		<div className="mc-backs" aria-hidden>
			<span className="qb">{backs.quarterback}</span>
			<span className="rb">{backs.runningBack}</span>
		</div>
		{children}
	</div>
);
