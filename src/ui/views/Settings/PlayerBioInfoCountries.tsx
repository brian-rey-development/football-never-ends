import { useEffect, useRef, useState } from "react";
import {
	Button,
	Cluster,
	FormTable,
	Menu,
	Stack,
	Table,
	TextField,
	VisuallyHidden,
	type Column,
	type MenuItem,
	IconButton,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	type Defaults,
	formatPlayerBioInfoState,
	type PageInfo,
	parseAndValidate,
	type PlayerBioInfoState,
	prune,
} from "./playerBioInfoState.ts";
import { SortButton } from "./SortButton.tsx";
import { orderBy } from "../../../common/utils.ts";
import { LEAGUE_DATABASE_VERSION } from "../../../common/constants.ts";
import { downloadFile } from "../../util/downloadFile.ts";
import { CountryFlag } from "../../components/CountryFlag.tsx";
import { ImportFileButton } from "../../components/ImportFileButton.tsx";
import { ResetMenu } from "./ResetMenu.tsx";
import {
	DeleteButton,
	ErrorLine,
	PageFooter,
	WeightField,
} from "./rowParts.tsx";

const T = copy.settings.editors.bio;
const C = copy.settings.editors.common;

const ImportButton = ({
	defaults,
	setErrorMessage,
	setInfoState,
}: {
	defaults: Defaults | undefined;
	setErrorMessage: (errorMessage?: string) => void;
	setInfoState: (injuries: PlayerBioInfoState) => void;
}) => (
	<ImportFileButton
		accept=".json,.gz,application/json,application/gzip"
		withFile={async (file) => {
			setErrorMessage();

			try {
				const { basicInfo } = await toWorker(
					"leagueFileUpload",
					"initialCheck",
					{
						file,
					},
				);

				if (basicInfo.gameAttributes) {
					setInfoState(
						formatPlayerBioInfoState(
							basicInfo.gameAttributes.playerBioInfo,
							defaults,
						),
					);
				} else {
					setErrorMessage(C.noSettingsInFile);
				}
			} catch (error) {
				setErrorMessage(error.message);
			}
		}}
	/>
);

const ExportButton = ({
	defaults,
	infoState,
}: {
	defaults: Defaults;
	infoState: PlayerBioInfoState;
}) => (
	<Button
		onClick={() => {
			const parsed = parseAndValidate(infoState);
			const pruned = prune(parsed, defaults, true);

			downloadFile(
				"playerBioInfo.json",
				JSON.stringify(
					{
						version: LEAGUE_DATABASE_VERSION,
						gameAttributes: { playerBioInfo: pruned },
					},
					undefined,
					2,
				),
				"application/json",
			);
		}}
	>
		{C.export}
	</Button>
);

type SetInfoState = (
	infoState:
		| PlayerBioInfoState
		| ((infoState: PlayerBioInfoState) => PlayerBioInfoState),
) => void;

type CountryRow = PlayerBioInfoState["countries"][number];

const newCustomCountry = (infoState: PlayerBioInfoState): CountryRow => ({
	id: Math.random(),
	country: T.newCountryName,
	frequency: "1",
	builtIn: false,
	defaultRaces: true,
	races: [...infoState.defaultRaces],
	defaultColleges: true,
	colleges: [...infoState.defaultColleges],
	fractionSkipCollege: "0.98",
	defaultNames: false,
	names: { first: [], last: [] },
	flag: undefined,
});

type ControlsProps = {
	defaults: Defaults;
	defaultsState: PlayerBioInfoState;
	infoState: PlayerBioInfoState;
	position: "top" | "bottom";
	setInfoState: SetInfoState;
};

const AddMenu = ({
	defaultsState,
	infoState,
	position,
	setInfoState,
}: Omit<ControlsProps, "defaults">) => {
	const addCountry = (newCountry: CountryRow) =>
		setInfoState((data) => ({
			...data,
			countries:
				position === "top"
					? [newCountry, ...data.countries]
					: [...data.countries, newCountry],
		}));
	const current = new Set(infoState.countries.map((row) => row.country));
	const items: MenuItem[] = [
		{
			id: "custom",
			label: C.custom,
			icon: "plus",
			onSelect: () => addCountry(newCustomCountry(infoState)),
		},
		...defaultsState.countries
			.filter((row) => !current.has(row.country))
			.map((row): MenuItem => ({
				id: String(row.id),
				label: row.country,
				icon: "plus",
				onSelect: () => addCountry({ ...row }),
			})),
	];
	return <Menu label={C.add} trigger={C.add} items={items} />;
};

const sortCountries = (
	infoState: PlayerBioInfoState,
	field: "country" | "frequency",
	direction: "asc" | "desc",
) =>
	field === "country"
		? orderBy(infoState.countries, field, direction)
		: orderBy(
				infoState.countries,
				(row) => Number.parseInt(row.frequency),
				direction,
			);

const Controls = (props: ControlsProps) => {
	const { defaults, infoState, setInfoState } = props;
	const [importErrorMessage, setImportErrorMessage] = useState<
		string | undefined
	>();

	return (
		<Stack gap="sm">
			<Cluster gap="sm" spread>
				<Cluster gap="xs">
					<AddMenu {...props} />
					<ResetMenu
						onDefault={() =>
							setInfoState(formatPlayerBioInfoState(undefined, defaults))
						}
						onClear={() => setInfoState((data) => ({ ...data, countries: [] }))}
						onSetAllWeights={() =>
							setInfoState((data) => ({
								...data,
								countries: data.countries.map((row) => ({
									...row,
									frequency: "1",
								})),
							}))
						}
					/>
					<SortButton
						nameField="country"
						nameLabel={T.country}
						storageKey="countries"
						onClick={(field, direction) =>
							setInfoState((data) => ({
								...data,
								countries: sortCountries(infoState, field, direction),
							}))
						}
					/>
				</Cluster>
				<Cluster gap="xs">
					<ImportButton
						defaults={defaults}
						setErrorMessage={setImportErrorMessage}
						setInfoState={setInfoState}
					/>
					<ExportButton defaults={defaults} infoState={infoState} />
				</Cluster>
			</Cluster>
			{importErrorMessage ? <ErrorLine>{importErrorMessage}</ErrorLine> : null}
		</Stack>
	);
};

type PageKey = "names" | "colleges" | "races" | "flag";
type Choice = "default" | "none" | "custom";

const PAGE_KEYS: readonly PageKey[] = ["names", "colleges", "races", "flag"];

const currentChoice = (key: PageKey, country: CountryRow): Choice => {
	if (key === "flag") {
		if (country.flag === undefined) {
			return "default";
		}
		return country.flag === "none" ? "none" : "custom";
	}
	const isDefault =
		country[`default${helpers.upperCaseFirstLetter(key)}` as const];
	return isDefault ? "default" : "custom";
};

type CellHandlers = {
	open: (key: PageKey, index: number) => void;
	onSetDefault: (key: PageKey, index: number) => void;
	onSetNone: (key: "flag", index: number) => void;
};

const choiceItems = (
	key: PageKey,
	index: number,
	current: Choice,
	handlers: CellHandlers,
): MenuItem[] => {
	const items: MenuItem[] = [
		{
			id: "default",
			label: C.default,
			icon: "undo",
			checked: current === "default",
			onSelect: () => handlers.onSetDefault(key, index),
		},
		{
			id: "custom",
			label: C.custom,
			icon: "edit",
			checked: current === "custom",
			onSelect: () => handlers.open(key, index),
		},
	];
	if (key === "flag") {
		items.push({
			id: "none",
			label: C.none,
			icon: "close",
			checked: current === "none",
			onSelect: () => handlers.onSetNone(key, index),
		});
	}
	return items;
};

const ChoiceCell = ({
	pageKey,
	country,
	index,
	handlers,
}: {
	pageKey: PageKey;
	country: CountryRow;
	index: number;
	handlers: CellHandlers;
}) => {
	if (pageKey === "names" && !country.builtIn) {
		return (
			<Button onClick={() => handlers.open(pageKey, index)}>{C.custom}</Button>
		);
	}
	const current = currentChoice(pageKey, country);
	return (
		<Menu
			label={T.pages[pageKey]}
			trigger={C[current]}
			items={choiceItems(pageKey, index, current, handlers)}
		/>
	);
};

type Item = { index: number; country: CountryRow };

type ColumnsArgs = {
	handlers: CellHandlers;
	handleChange: CountriesProps["handleChange"];
	setInfoState: SetInfoState;
};

const cloneCountry =
	(index: number, country: CountryRow): SetInfoStateFn =>
	(data) => {
		const countries = [...data.countries];
		countries.splice(index + 1, 0, { ...country, id: Math.random() });
		return { ...data, countries };
	};

type SetInfoStateFn = (data: PlayerBioInfoState) => PlayerBioInfoState;

const countryColumns = ({
	handlers,
	handleChange,
	setInfoState,
}: ColumnsArgs): Column<Item>[] => [
	{
		key: "country",
		label: T.country,
		align: "left",
		fill: true,
		cell: ({ index, country }) => (
			<TextField
				label={T.country}
				value={country.country}
				onChange={(value) => handleChange("country", index)(value)}
			/>
		),
	},
	{
		key: "weight",
		label: C.weight,
		cell: ({ index, country }) => (
			<WeightField
				value={country.frequency}
				onChange={(value) => handleChange("frequency", index)(value)}
			/>
		),
	},
	...PAGE_KEYS.map((pageKey): Column<Item> => ({
		key: pageKey,
		label: T.pages[pageKey],
		cell: ({ index, country }) => (
			<ChoiceCell
				pageKey={pageKey}
				country={country}
				index={index}
				handlers={handlers}
			/>
		),
	})),
	{
		key: "actions",
		label: <VisuallyHidden>{T.rowActions}</VisuallyHidden>,
		cell: ({ index, country }) => (
			<Cluster gap="xs">
				<CountryFlag country={country.country} override={country.flag} />
				<IconButton
					icon="copy"
					variant="quiet"
					label={T.clone}
					onClick={() => setInfoState(cloneCountry(index, country))}
				/>
				<DeleteButton
					onClick={() =>
						setInfoState((data) => ({
							...data,
							countries: data.countries.filter((row) => row !== country),
						}))
					}
				/>
			</Cluster>
		),
	},
];

type CountriesProps = {
	defaults: Defaults;
	defaultsState: PlayerBioInfoState;
	handleCancel: () => void;
	handleChange: (
		key: "country" | "frequency",
		i: number,
	) => (value: string) => void;
	handleSave: (event: {
		preventDefault: () => void;
		stopPropagation: () => void;
	}) => void;
	onSetDefault: (
		type: "colleges" | "flag" | "names" | "races",
		i: number,
	) => void;
	onSetNone: (type: "flag", i: number) => void;
	infoState: PlayerBioInfoState;
	setInfoState: SetInfoState;
	setPageInfo: (pageInfo: PageInfo) => void;
	countriesScroll: number;
	setCountriesScroll: (scrollTop: number) => void;
};

const useRestoredScroll = (
	props: Pick<CountriesProps, "countriesScroll" | "setCountriesScroll">,
) => {
	const { countriesScroll, setCountriesScroll } = props;
	const wrapperRef = useRef<HTMLDivElement | null>(null);
	const scroller = () =>
		wrapperRef.current?.closest<HTMLElement>(".ds-dialog-body");

	useEffect(() => {
		const element = scroller();
		if (element && countriesScroll !== 0) {
			element.scrollTop = countriesScroll;
			setCountriesScroll(0);
		}
	}, [countriesScroll, setCountriesScroll, wrapperRef]);

	const remember = () => setCountriesScroll(scroller()?.scrollTop ?? 0);
	return { wrapperRef, remember };
};

const DefaultPageButtons = ({
	open,
}: {
	open: (name: "colleges" | "races") => void;
}) => (
	<Cluster gap="sm">
		<Button onClick={() => open("colleges")}>{T.editDefaultColleges}</Button>
		<Button onClick={() => open("races")}>{T.editDefaultRaces}</Button>
	</Cluster>
);

export const CountriesEditor = (props: CountriesProps) => {
	const { infoState, setPageInfo } = props;
	const { wrapperRef, remember } = useRestoredScroll(props);
	const open = (name: PageKey, index: number) => {
		setPageInfo({ name, index });
		remember();
	};
	const openDefault = (name: "colleges" | "races") => {
		setPageInfo({ name, index: "default" });
		remember();
	};
	const controlsProps = {
		defaults: props.defaults,
		defaultsState: props.defaultsState,
		infoState,
		setInfoState: props.setInfoState,
	};
	const items = infoState.countries.map((country, index) => ({
		index,
		country,
	}));
	const columns = countryColumns({
		handlers: {
			open,
			onSetDefault: props.onSetDefault,
			onSetNone: props.onSetNone,
		},
		handleChange: props.handleChange,
		setInfoState: props.setInfoState,
	});

	return (
		<>
			<div ref={wrapperRef}>
				<Stack gap="md">
					<p>{T.intro}</p>
					<p>{T.introWeights}</p>
					<DefaultPageButtons open={openDefault} />
					<Controls {...controlsProps} position="top" />
					{items.length > 0 ? (
						<form onSubmit={props.handleSave}>
							<input type="submit" hidden />
							<FormTable>
								<Table
									dense
									rows={items}
									rowKey={(item) => item.country.id}
									columns={columns}
								/>
							</FormTable>
						</form>
					) : (
						<ErrorLine>{T.mustDefineCountry}</ErrorLine>
					)}
					{items.length > 0 ? (
						<Controls {...controlsProps} position="bottom" />
					) : null}
				</Stack>
			</div>
			<PageFooter
				onCancel={props.handleCancel}
				onSave={props.handleSave}
				saveLabel={copy.buttons.save}
				disabled={items.length === 0}
			/>
		</>
	);
};
