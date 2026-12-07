import { copy, fill } from "../../copy.ts";
import { ExplorerLayout, Panel, Table, TextLink, usePages } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { frivolityHeader } from "../Frivolities/shared.tsx";
import { columns } from "./columns.tsx";
import type { Relative, RelativesView } from "./model.ts";

const PAGE = 50;

const nameOf = (target: Relative) =>
	[target.firstName, target.lastName].filter(Boolean).join(" ");

const titleOf = (target: Relative | undefined) =>
	target
		? fill(copy.relatives.familyTitle, { name: nameOf(target) })
		: copy.relatives.relatives;

// Players with family in the league, or one player's whole family tree
const Relatives = (view: RelativesView) => {
	const { userTid } = useLocal(["userTid"]);
	const target =
		view.pid === undefined
			? undefined
			: view.players.find((p) => p.pid === view.pid);
	const { shown, pager } = usePages(
		view.players,
		PAGE,
		String(view.pid),
		"players",
	);
	return (
		<ExplorerLayout
			header={frivolityHeader({
				title: titleOf(target),
				meta: target ? copy.relatives.familyMeta : copy.relatives.description,
				facts: [{ label: copy.relatives.members, value: view.players.length }],
				actions: target ? (
					<TextLink href={helpers.leagueUrl(["frivolities", "relatives"])}>
						{copy.relatives.everyFamily}
					</TextLink>
				) : undefined,
			})}
		>
			<Panel title={copy.terms.players.label} meta={copy.relatives.meta} flush>
				<Table
					columns={columns(view, !!target)}
					rows={shown}
					rowKey={(p) => p.pid}
					isSubject={(p) => p.statsTids.includes(userTid)}
					empty={copy.relatives.empty}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

export default Relatives;
