import { HelpPopover } from "../../components/HelpPopover.tsx";
import { copy } from "../../copy.ts";
import { ALERT_GROUP_KEYS, type AlertGroup } from "../../util/alertPrefs.ts";

type Props = {
	muted: readonly AlertGroup[];
	onChange: (muted: AlertGroup[]) => void;
};

const toggled = (muted: readonly AlertGroup[], group: AlertGroup) =>
	muted.includes(group)
		? muted.filter((other) => other !== group)
		: [...muted, group];

const Choice = ({ group, muted, onChange }: Props & { group: AlertGroup }) => (
	<div className="form-check">
		<input
			className="form-check-input"
			type="checkbox"
			id={`options-alerts-${group}`}
			checked={!muted.includes(group)}
			onChange={() => onChange(toggled(muted, group))}
		/>
		<label className="form-check-label" htmlFor={`options-alerts-${group}`}>
			{copy.alerts.groups[group]}
		</label>
	</div>
);

const AllOrNone = ({ onChange }: Pick<Props, "onChange">) => (
	<div className="mt-1">
		<button
			className="btn btn-link p-0"
			type="button"
			onClick={() => onChange([])}
		>
			{copy.alerts.all}
		</button>{" "}
		|{" "}
		<button
			className="btn btn-link p-0"
			type="button"
			onClick={() => onChange([...ALERT_GROUP_KEYS])}
		>
			{copy.alerts.none}
		</button>
	</div>
);

// Which kinds of pop-up show during the season, saved in this browser for every league
export const AlertChoices = ({ muted, onChange }: Props) => (
	<div
		className="col-sm-3 col-6 mb-3"
		role="group"
		aria-labelledby="options-alerts"
	>
		<div className="form-label" id="options-alerts">
			{copy.alerts.title}{" "}
			<HelpPopover title={copy.alerts.title}>
				<p>{copy.alerts.tip}</p>
			</HelpPopover>
		</div>
		{ALERT_GROUP_KEYS.map((group) => (
			<Choice key={group} group={group} muted={muted} onChange={onChange} />
		))}
		<AllOrNone onChange={onChange} />
	</div>
);
