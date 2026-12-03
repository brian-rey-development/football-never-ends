import { copy, fill } from "../../copy.ts";

const Info = ({
	end,
	numRows,
	numRowsUnfiltered,
	start,
}: {
	end: number;
	numRows: number;
	numRowsUnfiltered: number;
	start: number;
}) => {
	const template =
		numRows !== numRowsUnfiltered
			? copy.dataTable.rangeFiltered
			: copy.dataTable.range;
	return (
		<div className="d-none d-sm-block">
			{fill(template, {
				start: numRows === 0 ? 0 : start,
				end,
				total: numRows,
				unfiltered: numRowsUnfiltered,
			})}
		</div>
	);
};

export default Info;
