import clsx from "clsx";
import type { SyntheticEvent } from "react";
import { Dropdown } from "react-bootstrap";
import { HelpPopover } from "../HelpPopover.tsx";
import type { DataTableRowMetadata } from "./types.ts";
import { copy } from "../../copy.ts";
import { richText } from "../../util/richText.tsx";

const T = copy.dataTable.controls;

const style = {
	height: 27,
	marginRight: 6,
};

const bulkSelectLabel = (hide: boolean, withActions: boolean) => {
	if (withActions) {
		return hide ? T.hideBulkSelectActions : T.bulkSelectActions;
	}
	return hide ? T.hideBulkSelect : T.bulkSelect;
};

const Controls = ({
	alwaysShowBulkSelectRows,
	bulkSelectRows,
	enableFilters,
	hideAllControls,
	metadataType,
	name,
	onBulkSelectRows,
	onExportCSV,
	onResetTable,
	onSearch,
	onSelectColumns,
	onToggleFilters,
	searchText,
}: {
	alwaysShowBulkSelectRows: boolean;
	bulkSelectRows: boolean;
	enableFilters: boolean;
	hideAllControls?: boolean;
	metadataType: DataTableRowMetadata["type"] | undefined;
	name: string;
	onBulkSelectRows: () => void;
	onExportCSV: () => void;
	onResetTable: () => void;
	onSearch: (a: SyntheticEvent<HTMLInputElement>) => void;
	onSelectColumns: () => void;
	onToggleFilters: () => void;
	searchText: string;
}) => {
	// flex-grow-1 is so the search input expands to its max-width when possible, and then ms-auto needs to be on the inner div otherwise it doesn't do anything
	return (
		<div className="d-flex flex-grow-1 ms-1">
			<div className="ms-auto" />
			{!hideAllControls ? (
				<>
					<div className="d-flex align-items-center" style={style}>
						<HelpPopover title={T.filtering.title}>
							{richText(T.filtering.body, {
								icon: <span className="glyphicon glyphicon-filter" />,
							})}
						</HelpPopover>
					</div>
					<button
						type="button"
						className={clsx("btn btn-sm btn-light-bordered", {
							active: enableFilters,
						})}
						aria-pressed={enableFilters}
						onClick={onToggleFilters}
						style={style}
						title={T.filter}
						aria-label={T.filter}
					>
						<span className="glyphicon glyphicon-filter" />
					</button>
					<input
						className="form-control form-control-sm datatable-search mb-2"
						onChange={onSearch}
						placeholder={T.search}
						type="search"
						value={searchText}
					/>
				</>
			) : null}
			<Dropdown>
				<Dropdown.Toggle
					bsPrefix="no-caret"
					id={`datatable-controls-${name}`}
					style={{
						cursor: "pointer",
						fontSize: 16,
						lineHeight: "30px",
						padding: "0 0 0 5px",
					}}
					title={T.actions}
					aria-label={T.actions}
					variant="btn-link border-0"
				>
					<span className="glyphicon glyphicon-option-vertical text-body-secondary" />
				</Dropdown.Toggle>
				<Dropdown.Menu>
					{metadataType === "player" || metadataType === "league" ? (
						<Dropdown.Item onClick={onBulkSelectRows}>
							{bulkSelectLabel(bulkSelectRows, alwaysShowBulkSelectRows)}
						</Dropdown.Item>
					) : null}
					<Dropdown.Item onClick={onSelectColumns}>
						{T.customizeColumns}
					</Dropdown.Item>
					<Dropdown.Item onClick={onExportCSV}>
						{T.downloadSpreadsheet}
					</Dropdown.Item>
					<Dropdown.Item onClick={onResetTable}>{T.resetTable}</Dropdown.Item>
				</Dropdown.Menu>
			</Dropdown>
		</div>
	);
};

export default Controls;
