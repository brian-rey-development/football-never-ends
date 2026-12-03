import type { Dispatch, SetStateAction } from "react";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { copy } from "../../copy.ts";

export const ShowStatTypes = ({
	showStatTypes,
	setShowStatTypes,
}: {
	showStatTypes: string[];
	setShowStatTypes: Dispatch<SetStateAction<string[]>>;
}) => {
	const statTypesAdv = dropdownOptions.statTypesAdv;

	const allStatTypes = [
		{ key: "bio", label: copy.advancedPlayerSearch.statTypes.bio },
		{ key: "ratings", label: copy.advancedPlayerSearch.statTypes.ratings },
		...statTypesAdv,
	];

	return (
		<>
			{allStatTypes.map((x) => {
				const id = `AdvancedPlayerSearchStatType-${x.key}`;
				return (
					<div className="form-check" key={x.key}>
						<input
							className="form-check-input"
							type="checkbox"
							checked={showStatTypes.includes(x.key as string)}
							id={id}
							onChange={(event) => {
								if (event.target.checked) {
									setShowStatTypes([...showStatTypes, x.key as string]);
								} else {
									setShowStatTypes(showStatTypes.filter((y) => y !== x.key));
								}
							}}
						/>
						<label className="form-check-label" htmlFor={id}>
							{Array.isArray(x.label) ? x.label.at(-1)!.text : x.label}
						</label>
					</div>
				);
			})}
		</>
	);
};
