import type { ReactNode } from "react";
import { ToneSwatch, type ToneKeyItem } from "./MatchParts.tsx";

const PERCENT = 100;

// The offensive groupings of a team as rows, each with its personnel code, the players on the field and its share of snaps
export const GroupingList = ({ children }: { children: ReactNode }) => (
	<ul className="mc-groupings">{children}</ul>
);

const RoleChips = ({
	roles,
	label,
}: {
	roles: readonly string[];
	label: string;
}) => (
	<span className="roles" aria-label={label}>
		{roles.map((role, i) => (
			<i key={i} className={role.toLowerCase()}>
				{role}
			</i>
		))}
	</span>
);

type GroupingBodyProps = {
	roles: readonly string[];
	label: string;
	share: number;
	note: ReactNode;
};

const GroupingBody = ({ roles, label, share, note }: GroupingBodyProps) => (
	<span className="body">
		<RoleChips roles={roles} label={label} />
		<span className="mc-meter">
			<u style={{ width: `${share * PERCENT}%` }} />
		</span>
		<small>{note}</small>
	</span>
);

type GroupingRowProps = {
	code: ReactNode;
	codeLabel: ReactNode;
	roles: readonly string[];
	rolesLabel: string;
	share: number;
	note: ReactNode;
	percent: ReactNode;
};

export const GroupingRow = ({
	code,
	codeLabel,
	roles,
	rolesLabel,
	share,
	note,
	percent,
}: GroupingRowProps) => (
	<li>
		<span className="code">
			<b>{code}</b>
			<small>{codeLabel}</small>
		</span>
		<GroupingBody roles={roles} label={rolesLabel} share={share} note={note} />
		<b className="pct">{percent}</b>
	</li>
);

// The four downs as rows, each with how often the team passed or ran and the yards a play gained
export const DownList = ({ children }: { children: ReactNode }) => (
	<ul className="mc-downs">{children}</ul>
);

// One bar split into the passes and the runs of a down, sized by their counts. With neither it stays empty
export const PlaySplitBar = ({ pass, run }: { pass: number; run: number }) => (
	<span className="mc-split-bar">
		{pass + run === 0 ? null : (
			<>
				<i className="pass" style={{ flexGrow: pass }} />
				<i className="run" style={{ flexGrow: run }} />
			</>
		)}
	</span>
);

export const DownRow = ({
	down,
	bar,
	note,
	yards,
}: {
	down: ReactNode;
	bar: ReactNode;
	note: ReactNode;
	yards: ReactNode;
}) => (
	<li>
		<span className="down">{down}</span>
		<span className="body">
			{bar}
			<small>{note}</small>
		</span>
		<small className="ypp">{yards}</small>
	</li>
);

// A key of tone swatches that sits inside a heading line, as a span so it flows with the title
export const ToneKeyInline = ({ items }: { items: readonly ToneKeyItem[] }) => (
	<span className="ds-key">
		{items.map((item) => (
			<span key={item.tone}>
				<ToneSwatch tone={item.tone} />
				{item.label}
			</span>
		))}
	</span>
);
