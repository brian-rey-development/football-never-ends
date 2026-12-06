import clsx from "clsx";
import type { ReactNode } from "react";
import { bandVars } from "../charts/accent.ts";
import { Surface, useSurfaceGuard } from "../layout/Layout.tsx";
import { HeaderBack, usePageTitle } from "../layout/PageHeader.tsx";
import { Pairs, type PairRows } from "../text/Pairs.tsx";
import { TeamMark, type MarkTeam } from "./TeamMark.tsx";

// A team's identity behind the header: its color as the band, its logo beside the context and its abbreviation as a watermark
export type EntityBrand = {
	colors: readonly string[];
	mark?: MarkTeam;
	watermark: string;
};

// A person's face as the header's media. The header makes room for the portrait's shape and washes it with the team band
export const Portrait = ({ children }: { children: ReactNode }) => (
	<div className="ds-portrait">{children}</div>
);

type EntityProps = {
	media?: ReactNode;
	context?: ReactNode;
	title: string;
	facts?: PairRows;
	details?: ReactNode[];
	extra?: ReactNode;
	actions?: ReactNode;
	summary?: ReactNode;
	tabs?: ReactNode;
	brand?: EntityBrand;
};

// Plain sentences under the facts, one line each
const Details = ({ lines }: { lines: ReactNode[] }) => (
	<>
		{lines.map((line, i) => (
			<p key={i} className="ds-entity-details">
				{line}
			</p>
		))}
	</>
);

const EntityContext = ({
	context,
	mark,
}: {
	context: ReactNode;
	mark: MarkTeam | undefined;
}) => (
	<div className="ds-entity-context">
		{mark ? <TeamMark team={mark} size="md" /> : null}
		{context}
	</div>
);

const EntityIdentity = ({
	media,
	context,
	title,
	facts,
	details,
	extra,
	actions,
	mark,
}: Omit<EntityProps, "summary" | "tabs" | "brand"> & { mark?: MarkTeam }) => (
	<div className="ds-entity-top">
		{media ? <div className="ds-entity-media">{media}</div> : null}
		<div className="ds-entity-id">
			{context ? <EntityContext context={context} mark={mark} /> : null}
			<h1 className="ds-entity-title">{title}</h1>
			{facts && facts.length > 0 ? <Pairs rows={facts} /> : null}
			{details ? <Details lines={details} /> : null}
			{extra}
		</div>
		{actions ? <div className="ds-entity-actions">{actions}</div> : null}
	</div>
);

const EntityBand = ({
	brand,
	children,
}: {
	brand: EntityBrand;
	children: ReactNode;
}) => (
	<div className="ds-entity-band" style={bandVars(brand.colors)}>
		<span className="ds-entity-watermark" aria-hidden="true">
			<span>{brand.watermark}</span>
		</span>
		{children}
	</div>
);

// The top of every page about one thing: a player, a team, a game. Identity on the left, actions on the right, then key figures, then the tabs. A brand draws the identity on the team's color
export const EntityHeader = ({
	summary,
	tabs,
	brand,
	...identity
}: EntityProps) => {
	useSurfaceGuard("EntityHeader");
	usePageTitle(identity.title);
	const top = <EntityIdentity {...identity} mark={brand?.mark} />;
	return (
		<>
			<HeaderBack />
			<header className={clsx("ds-entity", brand && "ds-entity-branded")}>
				<Surface name="EntityHeader">
					{brand ? <EntityBand brand={brand}>{top}</EntityBand> : top}
					{summary ? <div className="ds-entity-summary">{summary}</div> : null}
					{tabs}
				</Surface>
			</header>
		</>
	);
};
