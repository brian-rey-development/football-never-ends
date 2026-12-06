import { uiStrings } from "../host.ts";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../controls/Controls.tsx";
import { Icon } from "../text/Icon.tsx";
import { Cluster } from "../layout/Layout.tsx";
import { Scoreboard, type BoardGame } from "./Scoreboard.tsx";

export type RowGame = BoardGame & { key: string | number };

// Arrows move the strip by what fits on screen, four games on a desk and two on a phone
const useStrip = () => {
	const ref = useRef<HTMLUListElement>(null);
	const [ends, setEnds] = useState({ start: true, end: true });
	const measure = useCallback(() => {
		const el = ref.current;
		if (el) {
			setEnds({
				start: el.scrollLeft <= 1,
				end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
			});
		}
	}, []);
	useEffect(() => {
		measure();
		window.addEventListener("resize", measure);
		return () => window.removeEventListener("resize", measure);
	}, [measure]);
	const move = (direction: 1 | -1) =>
		ref.current?.scrollBy({
			left: direction * ref.current.clientWidth,
			behavior: "smooth",
		});
	return { ref, ends, measure, move };
};

const Arrows = ({ strip }: { strip: ReturnType<typeof useStrip> }) =>
	strip.ends.start && strip.ends.end ? null : (
		<Cluster gap="xs">
			<Button
				variant="quiet"
				aria-label={uiStrings().scoreStrip.back}
				disabled={strip.ends.start}
				reason={uiStrings().scoreStrip.atStart}
				onClick={() => strip.move(-1)}
			>
				<Icon name="chevronLeft" />
			</Button>
			<Button
				variant="quiet"
				aria-label={uiStrings().scoreStrip.forward}
				disabled={strip.ends.end}
				reason={uiStrings().scoreStrip.atEnd}
				onClick={() => strip.move(1)}
			>
				<Icon name="chevronRight" />
			</Button>
		</Cluster>
	);

// Games as small cards straight on the page, never inside a panel, paged with arrows, each opening its box score
export const ScoreboardRow = ({
	title,
	link,
	games,
}: {
	title: string;
	link?: ReactNode;
	games: RowGame[];
}) => {
	const strip = useStrip();
	const id = useId();
	return (
		<section className="ds-strip" aria-labelledby={id}>
			<header className="ds-strip-head">
				<h2 id={id} className="ds-panel-title">
					{title}
				</h2>
				<Cluster gap="md">
					{link}
					<Arrows strip={strip} />
				</Cluster>
			</header>
			<ul className="ds-strip-games" ref={strip.ref} onScroll={strip.measure}>
				{games.map((game) => (
					<li key={game.key}>
						<Scoreboard game={game} size="strip" />
					</li>
				))}
			</ul>
		</section>
	);
};
