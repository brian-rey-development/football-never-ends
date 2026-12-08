import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

const teamVars = (color: string | undefined, trim?: string) =>
	({
		"--team": color ?? "var(--surface-strong)",
		"--trim": trim ?? "var(--ink-3)",
	}) as CSSProperties;

// The pregame screen: lit for night, with both teams facing each other
export const SetupStage = ({ children }: { children: ReactNode }) => (
	<div className="mc-setup ds-night">{children}</div>
);

export const Matchup = ({
	left,
	middle,
	right,
}: {
	left: ReactNode;
	middle: ReactNode;
	right: ReactNode;
}) => (
	<div className="mc-matchup">
		{left}
		<div className="mc-versus">{middle}</div>
		{right}
	</div>
);

type BannerProps = {
	end: "left" | "right";
	color: string | undefined;
	trim: string | undefined;
	portrait: string | undefined;
	logo: ReactNode;
	label: string;
	city: string;
	name: string;
	facts: ReactNode;
	children: ReactNode;
};

const Plate = ({
	logo,
	label,
	city,
	name,
	facts,
}: Pick<BannerProps, "logo" | "label" | "city" | "name" | "facts">) => (
	<div className="plate">
		<div className="logo">{logo}</div>
		<div className="words">
			<small>{label}</small>
			<span>{city}</span>
			<strong>{name}</strong>
			<p>{facts}</p>
		</div>
	</div>
);

// One team's half: its player, its name on its own colors and the choices that pick it
export const TeamBanner = ({
	end,
	color,
	trim,
	portrait,
	children,
	...plate
}: BannerProps) => (
	<section
		className={clsx("mc-banner", end)}
		style={teamVars(color, trim)}
		aria-label={plate.label}
	>
		<div className="hero" aria-hidden>
			{portrait ? <img src={portrait} alt="" /> : null}
		</div>
		<Plate {...plate} />
		<div className="picks">{children}</div>
	</section>
);

export type TapeRow = {
	label: string;
	left: number | undefined;
	right: number | undefined;
};

const Figure = ({
	value,
	other,
	end,
}: {
	value: number | undefined;
	other: number | undefined;
	end: "left" | "right";
}) => (
	<span className={clsx("figure", end, (value ?? 0) > (other ?? 0) && "ahead")}>
		<b>{value ?? ""}</b>
		<i>
			<u style={{ width: `${value ?? 0}%` }} />
		</i>
	</span>
);

// Unit against unit, the way a broadcast sets two teams side by side
export const Tape = ({
	title,
	colors,
	rows,
}: {
	title: string;
	colors: readonly [string | undefined, string | undefined];
	rows: readonly TapeRow[];
}) => (
	<section
		className="mc-tape"
		aria-label={title}
		style={teamVars(colors[0], colors[1])}
	>
		<h2>{title}</h2>
		{rows.map(({ label, left, right }) => (
			<div className="row" key={label}>
				<Figure value={left} other={right} end="left" />
				<span className="label">{label}</span>
				<Figure value={right} other={left} end="right" />
			</div>
		))}
	</section>
);

export const WatchList = ({
	title,
	color,
	children,
}: {
	title: string;
	color: string | undefined;
	children: ReactNode;
}) => (
	<section className="mc-watch" style={teamVars(color)} aria-label={title}>
		<h2>{title}</h2>
		<div>{children}</div>
	</section>
);

export const WatchCard = ({
	face,
	line,
	name,
	ovr,
}: {
	face: ReactNode;
	line: string;
	name: ReactNode;
	ovr: number;
}) => (
	<article>
		<div className="face">{face}</div>
		<div className="words">
			<small>{line}</small>
			<strong>{name}</strong>
		</div>
		<b>{ovr}</b>
	</article>
);

// The ways to play, each a card that says what you will be doing
export const ModeCards = <Id extends string>({
	label,
	value,
	items,
	onChange,
}: {
	label: string;
	value: Id;
	items: readonly { id: Id; title: string; note: string }[];
	onChange: (id: Id) => void;
}) => (
	<div className="mc-modes" role="group" aria-label={label}>
		{items.map((item) => (
			<button
				key={item.id}
				type="button"
				aria-pressed={item.id === value}
				onClick={() => onChange(item.id)}
			>
				<strong>{item.title}</strong>
				<span>{item.note}</span>
			</button>
		))}
	</div>
);

export const SidePair = ({ children }: { children: ReactNode }) => (
	<div className="mc-pair">{children}</div>
);

export const Versus = ({
	word,
	children,
}: {
	word: string;
	children: ReactNode;
}) => (
	<>
		<strong aria-hidden>{word}</strong>
		{children}
	</>
);

export const SetupPanel = ({ children }: { children: ReactNode }) => (
	<div className="mc-setup-panel">{children}</div>
);

export const KickoffButton = ({
	busy,
	onClick,
	children,
}: {
	busy: boolean;
	onClick: () => void;
	children: ReactNode;
}) => (
	<div className="mc-dock">
		<button
			type="button"
			className="mc-kickoff"
			aria-disabled={busy}
			onClick={busy ? undefined : onClick}
		>
			{children}
		</button>
	</div>
);
