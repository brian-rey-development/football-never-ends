import type { MenuItem } from "@fne/ui";
import { confirm } from "../../util/confirm.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { League } from "./model.ts";
import { copy, fill } from "../../copy.ts";

export type Busy = (lid: number | undefined) => void;

const rename = async (l: League) => {
	const name = await confirm(copy.dashboard.dialogs.renamePrompt, {
		defaultValue: l.name,
		okText: copy.dashboard.dialogs.renameOk,
	});
	if (typeof name === "string") {
		await toWorker("main", "updateLeague", { lid: l.lid, obj: { name } });
	}
};

const clone = async (l: League, setBusy: Busy) => {
	setBusy(l.lid);
	try {
		const name = await toWorker("main", "cloneLeague", l.lid);
		showNotification({
			type: "info",
			text: fill(copy.dashboard.dialogs.cloned, { name }),
		});
	} catch (error) {
		showNotification({
			type: "error",
			text: error instanceof Error ? error.message : String(error),
		});
	} finally {
		setBusy(undefined);
	}
};

const remove = async (l: League, setBusy: Busy) => {
	const proceed = await confirm(
		fill(copy.dashboard.dialogs.deleteConfirm, { name: l.name }),
		{ okText: copy.dashboard.dialogs.deleteOk },
	);
	if (proceed) {
		setBusy(l.lid);
		await toWorker("main", "removeLeague", l.lid);
		setBusy(undefined);
	}
};

const star = (l: League) =>
	toWorker("main", "updateLeague", {
		lid: l.lid,
		obj: { starred: !l.starred },
	});

export const leagueMenu = (
	l: League,
	setBusy: Busy,
	disabled: boolean,
): MenuItem[] => [
	{
		id: "star",
		label: l.starred ? copy.dashboard.menu.unstar : copy.dashboard.menu.star,
		icon: l.starred ? "starFilled" : "star",
		onSelect: () => void star(l),
		disabled,
	},
	{
		id: "rename",
		label: copy.dashboard.menu.rename,
		icon: "edit",
		onSelect: () => void rename(l),
		disabled,
	},
	{
		id: "clone",
		label: copy.dashboard.menu.clone,
		icon: "copy",
		onSelect: () => void clone(l, setBusy),
		disabled,
	},
	{
		id: "import",
		label: copy.dashboard.menu.import,
		icon: "import",
		href: `/new_league/${l.lid}`,
		disabled,
	},
	{
		id: "export",
		label: copy.dashboard.menu.export,
		icon: "export",
		href: `/l/${l.lid}/export_league`,
		disabled,
	},
	{
		id: "delete",
		label: copy.dashboard.menu.delete,
		icon: "trash",
		onSelect: () => void remove(l, setBusy),
		danger: true,
		disabled,
	},
];
