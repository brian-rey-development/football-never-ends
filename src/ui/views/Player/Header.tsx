import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { ordinal, type Range } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import {
	NoteDialog,
	NoteLine,
	noteLabel,
} from "../../components/NoteDialog.tsx";
import { countText } from "../../../common/countText.ts";
import { useState, type ReactNode } from "react";
import {
	Button,
	EntityNote,
	Portrait,
	StatGrid,
	Tip,
	type DetailPair,
	type EntityBrand,
	type ProfileIdentity,
	type StatItem,
	Text,
	TextButton,
} from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import {
	type FootballProfile,
	type ProfileStatus,
	roleSpan,
} from "@fne/football";
import type { View } from "@fne/contract";
import { Height } from "../../components/Height.tsx";
import {
	NegotiationModal,
	useNegotiationModal,
} from "../../components/NegotiationModal.tsx";
import { WatchBlock } from "../../components/WatchBlock.tsx";
import { Weight } from "../../components/Weight.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { whenBlocked } from "../../util/whenBlocked.ts";
import { positionName } from "./labels.ts";
import { UNKNOWN_POT_TITLE } from "../../components/ScoutingReport.tsx";
import { UNKNOWN_ABILITY_TITLE } from "../../components/ScoutedRange.tsx";
import { roleText, roleTitle } from "../../util/gradeText.ts";
import { money } from "../../components/domain/money.ts";

export type HeaderProps = Pick<
	View<"player">,
	| "player"
	| "teamColors"
	| "teamJersey"
	| "teamName"
	| "teamURL"
	| "franchise"
	| "willingToSign"
> & {
	profile: FootballProfile;
};

type P = View<"player">["player"];

const ARCHETYPE_TRAITS: Partial<Record<string, string>> =
	copy.player.header.archetypeTraits;

const archetypeTip = (archetype: string) =>
	ARCHETYPE_TRAITS[archetype] ?? copy.player.header.archetypeTip;

const H = copy.player.header;

const draftPair = (p: P, status: ProfileStatus): DetailPair => {
	if (status === "prospect") {
		return { label: H.pairs.draftClass, value: p.draft.year };
	}
	if (p.draft.round === 0) {
		return { label: H.pairs.undrafted, value: p.draft.year };
	}
	return {
		label: H.pairs.drafted,
		value: fill(H.draftPick, {
			year: p.draft.year,
			round: p.draft.round,
			pick: p.draft.pick,
		}),
	};
};

const tenurePairs = (profile: FootballProfile): DetailPair[] => {
	if (profile.status === "prospect") {
		return [];
	}
	return [
		{
			label: H.pairs.experience,
			value:
				profile.yearsInLeague <= 1
					? H.rookie
					: fill(H.nthSeason, { ordinal: ordinal(profile.yearsInLeague) }),
		},
	];
};

const rolePairs = (p: P, profile: FootballProfile): DetailPair[] => [
	{ label: H.pairs.position, value: positionName(profile.pos) },
	...(p.jerseyNumber ? [{ label: H.pairs.number, value: p.jerseyNumber }] : []),
	...stylePairs(profile.archetype),
	...tenurePairs(profile),
];

const collegePairs = (p: P, profile: FootballProfile): DetailPair[] => {
	if (!p.college) {
		return [];
	}
	const program = profile.collegeProgram;
	const value = program ? (
		<a href={helpers.leagueUrl(["college_program", program.abbrev])}>
			{p.college}
		</a>
	) : (
		p.college
	);
	return [{ label: H.pairs.college, value }];
};

export const stylePairs = (archetype: string | undefined): DetailPair[] =>
	archetype
		? [
				{
					label: H.pairs.style,
					value: <Tip tip={archetypeTip(archetype)}>{archetype}</Tip>,
				},
			]
		: [];

export const sizePair = (inches: number, pounds: number): DetailPair => ({
	label: H.pairs.size,
	value: (
		<>
			<Height inches={inches} />, <Weight pounds={pounds} />
		</>
	),
});

const bioPairs = (p: P, profile: FootballProfile): DetailPair[] => [
	{ label: H.pairs.age, value: p.age },
	sizePair(p.hgt, p.weight),
	...collegePairs(p, profile),
	draftPair(p, profile.status),
];

const tradeLabel = (tradeFor: boolean) =>
	tradeFor
		? copy.player.header.tradeFor
		: copy.players.shared.addToTradingBlock;

// The one action that fits where the player is: sign him, trade for him or shop him
const PrimaryAction = ({
	p,
	willingToSign,
}: {
	p: P;
	willingToSign: boolean;
}) => {
	const { spectator, userTid } = useLocal(["spectator", "userTid"]);
	const negotiationModal = useNegotiationModal();
	const tradeFor = p.tid !== userTid && p.tid >= 0;
	if (spectator) {
		return null;
	}
	if (p.tid === PLAYER.FREE_AGENT) {
		return (
			<>
				<Button
					variant="primary"
					disabled={!willingToSign}
					reason={copy.player.unavailable.unwilling}
					onClick={() => negotiationModal.negotiate(p.pid)}
				>
					{copy.player.header.negotiate}
				</Button>
				<NegotiationModal {...negotiationModal.props} />
			</>
		);
	}
	return tradeFor || p.tid === userTid ? (
		<Button
			variant="primary"
			{...whenBlocked(p.untradable ? p.untradableMsg : undefined)}
			onClick={() =>
				tradeFor
					? toWorker("actions", "tradeFor", { pid: p.pid })
					: toWorker("actions", "addToTradingBlock", { pids: [p.pid] })
			}
		>
			{tradeLabel(tradeFor)}
		</Button>
	) : null;
};

// Watching is a state worth seeing at a glance and the primary action is the reason to open the page. Every other action sits beside what it acts on
const Actions = ({ p, willingToSign }: { p: P; willingToSign: boolean }) => (
	<>
		<WatchBlock pid={p.pid} defaultWatch={p.watch} labeled />
		<PrimaryAction p={p} willingToSign={willingToSign} />
	</>
);

// The note sits under the facts it comments on, with the link that writes it
export const NoteRow = ({
	pid,
	note,
	name,
}: {
	pid: number;
	note: string | undefined;
	name: string;
}) => {
	const [open, setOpen] = useState(false);
	return (
		<EntityNote>
			<NoteLine note={note} />
			<TextButton onClick={() => setOpen(true)}>{noteLabel(note)}</TextButton>
			<NoteDialog
				info={{ type: "player", pid }}
				note={note}
				title={fill(H.noteTitle, { name })}
				open={open}
				onClose={() => setOpen(false)}
			/>
		</EntityNote>
	);
};

// The word Injured carries the state, so the color only repeats it
const injuredItem = (games: number, type: string | undefined): StatItem => {
	const out = countText(games, copy.players.shared.units.game);
	return {
		label: copy.terms.status.label,
		value: <Text tone="loss">{copy.player.header.injured}</Text>,
		note: type
			? fill(copy.player.header.injuryNote, { type, games: out })
			: fill(copy.players.shared.out, { games: out }),
	};
};

const statusItem = (profile: FootballProfile): StatItem => {
	const { gamesRemaining, injuryType, lastInjury } = profile.availability;
	if (gamesRemaining > 0) {
		return injuredItem(gamesRemaining, injuryType);
	}
	return {
		label: copy.terms.status.label,
		value: copy.players.shared.healthy,
		note: lastInjury
			? fill(copy.player.header.lastInjury, {
					season: lastInjury.season,
					type: lastInjury.type.toLowerCase(),
				})
			: copy.players.shared.noInjuries,
	};
};

const draftClassItem = (p: P): StatItem => ({
	label: copy.player.header.draftClassLabel,
	value: p.draft.year,
	note: copy.player.header.draftClassNote,
});

const contractItem = (profile: FootballProfile): StatItem => {
	const { years, exp, asking } = profile.contract;
	const first = years[0];
	return {
		label: asking ? copy.player.header.askingFor : copy.terms.contract.label,
		value: first ? money(first.amount) : copy.players.shared.none,
		note:
			exp === undefined
				? undefined
				: asking
					? fill(copy.players.shared.through, { exp })
					: fill(copy.player.header.perYearThrough, { exp }),
	};
};

// The header names roles, and the scouted numbers wait on the Scouting tab
const RoleValue = ({
	range,
	starterOvr,
	unknownTip,
}: {
	range: Range | undefined;
	starterOvr: number | undefined;
	unknownTip: string;
}) => {
	const span =
		range && starterOvr !== undefined ? roleSpan(range, starterOvr) : undefined;
	return span ? (
		<Tip tip={roleTitle(span)}>{roleText(span)}</Tip>
	) : (
		<Tip tip={unknownTip}>{copy.scouting.notEvaluated}</Tip>
	);
};

export const projectionItem = (profile: FootballProfile): StatItem => {
	const { pot } = profile;
	return {
		label: copy.terms.potentialRole.label,
		value: (
			<RoleValue
				range={pot}
				starterOvr={profile.starterOvr}
				unknownTip={UNKNOWN_POT_TITLE}
			/>
		),
	};
};

export const abilityItem = (profile: FootballProfile): StatItem => ({
	label: copy.terms.currentRole.label,
	value: (
		<RoleValue
			range={profile.ovr}
			starterOvr={profile.starterOvr}
			unknownTip={UNKNOWN_ABILITY_TITLE}
		/>
	),
});

const Assessment = ({ p, profile }: { p: P; profile: FootballProfile }) => (
	<StatGrid
		items={[
			abilityItem(profile),
			projectionItem(profile),
			profile.status === "prospect" ? draftClassItem(p) : contractItem(profile),
			statusItem(profile),
		]}
	/>
);

const brandOf = (
	franchise: HeaderProps["franchise"],
	teamColors: HeaderProps["teamColors"],
): EntityBrand | undefined =>
	franchise
		? {
				colors: teamColors,
				mark: { ...franchise, color: teamColors[0] },
				watermark: franchise.abbrev,
			}
		: undefined;

const TeamContext = ({
	franchise,
	teamName,
	teamURL,
}: Pick<HeaderProps, "franchise" | "teamName" | "teamURL">) => (
	<>
		{teamURL ? <a href={teamURL}>{teamName}</a> : <span>{teamName}</span>}
		{franchise?.division ? (
			<Text tone="muted">{franchise.division}</Text>
		) : null}
	</>
);

// The identity the profile layout draws: the team's band, the portrait, the facts, the note, the figures that sum the player up and the one action that fits where he is
export const playerIdentity = (
	{
		player: p,
		profile,
		franchise,
		teamColors,
		teamName,
		teamURL,
		willingToSign,
	}: HeaderProps,
	tabs: ReactNode,
): ProfileIdentity => ({
	brand: brandOf(franchise, teamColors),
	media: (
		<Portrait>
			<Avatar
				kind="player"
				age={p.age}
				face={p.face}
				imgURL={p.imgURL}
				colors={teamColors}
				number={p.jerseyNumber}
			/>
		</Portrait>
	),
	context: (
		<TeamContext franchise={franchise} teamName={teamName} teamURL={teamURL} />
	),
	name: p.name,
	facts: [rolePairs(p, profile), bioPairs(p, profile)],
	extra: <NoteRow pid={p.pid} note={p.note} name={p.name} />,
	actions: <Actions p={p} willingToSign={willingToSign} />,
	summary: <Assessment p={p} profile={profile} />,
	tabs,
});
