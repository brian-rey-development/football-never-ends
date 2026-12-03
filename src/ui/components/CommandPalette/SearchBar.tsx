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
		className="form-control shadow-none border-0 ps-1 pe-0"
		type="text"
		placeholder={`${copy.commandPalette.search} ${mode?.description ?? copy.commandPalette.pages}...`}
		style={{
			fontSize: 15,
		}}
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
	<div className="ds-dialog-sticky-head ps-3 pe-0 py-1">
		<span
			className="glyphicon glyphicon-search"
			style={{
				paddingBottom: 2,
			}}
		></span>
		<form
			className="flex-grow-1"
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
		>
			<div className="input-group ps-1">
				{mode ? (
					<span
						className="input-group-text px-1 border-0 rounded-3 justify-content-center"
						style={{ minWidth: 21 }}
					>
						{mode.key}
					</span>
				) : null}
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
