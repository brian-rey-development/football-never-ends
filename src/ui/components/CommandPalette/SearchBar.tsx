import type { KeyboardEvent } from "react";
import { copy } from "../../copy.ts";
import { focusOnMount } from "../../util/refCallbacks.ts";
import type { Mode } from "./types.ts";

const SearchInput = ({
	mode,
	onBackspace,
	onChange,
	value,
}: {
	mode: Mode | undefined;
	onBackspace: () => void;
	onChange: (text: string) => void;
	value: string;
}) => (
	<input
		ref={focusOnMount}
		className="palette-input"
		type="text"
		placeholder={`${copy.commandPalette.search} ${mode?.description ?? copy.commandPalette.pages}...`}
		value={value}
		onChange={(event) => onChange(event.target.value)}
		onKeyDown={(event: KeyboardEvent) => {
			if (event.code === "Backspace") {
				onBackspace();
			}
		}}
	/>
);

export const SearchBar = ({
	mode,
	onBackspace,
	onChange,
	onSubmit,
	value,
}: {
	mode: Mode | undefined;
	onBackspace: () => void;
	onChange: (text: string) => void;
	onSubmit: () => void;
	value: string;
}) => (
	<div className="ds-dialog-sticky-head palette-head">
		<span
			className="glyphicon glyphicon-search"
			style={{
				paddingBottom: 2,
			}}
		></span>
		<form
			className="palette-form"
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
		>
			<div className="palette-field">
				{mode ? <span className="palette-mode">{mode.key}</span> : null}
				<SearchInput
					mode={mode}
					onBackspace={onBackspace}
					onChange={onChange}
					value={value}
				/>
			</div>
		</form>
	</div>
);
