import { Button } from "@fne/ui";
import { copy } from "../../copy.ts";
import { unsavedText } from "./model.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

type ModelProps = { page: SettingsPageModel };

const DiscardButton = ({ page }: ModelProps) => (
	<Button
		variant="quiet"
		disabled={page.view.unsaved === 0 || page.submitting}
		onClick={page.draft.discard}
	>
		{copy.settings.discard}
	</Button>
);

const BackButton = ({ page }: ModelProps) =>
	page.back ? (
		<Button disabled={page.submitting} onClick={page.back}>
			{copy.settings.newLeague.back}
		</Button>
	) : null;

// A new league is created from here whether or not anything changed, while an existing league only saves changes
const SubmitButton = ({ page }: ModelProps) => (
	<Button
		variant="primary"
		type="submit"
		disabled={page.submitting || (!page.isNewLeague && page.view.unsaved === 0)}
	>
		{page.saveText}
	</Button>
);

// Sticks to the bottom of the settings column, so saving is always one click away however far down the list the user is
export const SaveBar = ({ page }: ModelProps) => (
	<div className="ds-savebar">
		<span className="ds-savebar-status" role="status">
			{unsavedText(page.view.unsaved, page.isNewLeague)}
		</span>
		<DiscardButton page={page} />
		<BackButton page={page} />
		<SubmitButton page={page} />
	</div>
);
