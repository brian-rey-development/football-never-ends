import type { ReactNode } from "react";
import { COURT } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import type { ExhibitionState } from "./useExhibitionState.ts";

const OptionCheck = ({
	id,
	checked,
	disabled,
	onToggle,
	className,
	children,
}: {
	id: string;
	checked: boolean;
	disabled: boolean;
	onToggle: () => void;
	className: string;
	children: ReactNode;
}) => (
	<div className={className}>
		<input
			className="form-check-input"
			type="checkbox"
			id={id}
			checked={checked}
			disabled={disabled}
			onChange={onToggle}
		/>
		<label className="form-check-label" htmlFor={id}>
			{children}
		</label>
	</div>
);

export const GameOptions = ({
	neutralSite,
	setNeutralSite,
	healInjuries,
	setHealInjuries,
	setSwapHomeAway,
	simmingGame,
}: ExhibitionState) => (
	<div className="d-flex mb-3">
		<div>
			<OptionCheck
				className="form-check mb-2"
				id="neutralSiteCheck"
				checked={neutralSite}
				disabled={simmingGame}
				onToggle={() => {
					setNeutralSite(!neutralSite);
				}}
			>
				{copy.exhibition.neutral} {COURT}
			</OptionCheck>

			<OptionCheck
				className="form-check"
				id="healInjuriesCheck"
				checked={healInjuries}
				disabled={simmingGame}
				onToggle={() => {
					setHealInjuries(!healInjuries);
				}}
			>
				{copy.exhibition.healInjuries}
			</OptionCheck>
		</div>

		{!neutralSite ? (
			<button
				className="btn py-1 btn-light-bordered ms-2"
				type="button"
				onClick={() => {
					setSwapHomeAway((swap) => !swap);
				}}
			>
				{copy.exhibition.swap}
				<br />
				{copy.exhibition.homeAway}
			</button>
		) : null}
	</div>
);
