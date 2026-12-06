import { Button } from "@fne/ui";
import { useRef, type ChangeEvent } from "react";
import { copy } from "../../copy.ts";
import { resetFileInput } from "../../util/resetFileInput.ts";

export const ImportCsvButton = ({
	disabled,
	onFileUpload,
}: {
	disabled: boolean;
	onFileUpload: (event: ChangeEvent<HTMLInputElement>) => void;
}) => {
	const input = useRef<HTMLInputElement>(null);
	return (
		<>
			<Button disabled={disabled} onClick={() => input.current?.click()}>
				{copy.scheduleEditor.importCsv}
			</Button>
			<input
				ref={input}
				type="file"
				accept=".csv,text/csv"
				hidden
				onClick={resetFileInput}
				onChange={onFileUpload}
			/>
		</>
	);
};
