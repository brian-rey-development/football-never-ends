export type CollegeIdentity = {
	nickname: string;
	// Dark enough to carry white text
	color: string;
	jersey: [string, string, string];
};

// By program abbreviation. A program that is not here shows its abbreviation in a neutral mark.
export const COLLEGE_IDENTITY: Record<string, CollegeIdentity> = {
	AF: {
		nickname: "Falcons",
		color: "#003594",
		jersey: ["#003594", "#ffffff", "#ffffff"],
	},
	AKR: {
		nickname: "Zips",
		color: "#041e42",
		jersey: ["#041e42", "#c5b783", "#ffffff"],
	},
	ALA: {
		nickname: "Crimson Tide",
		color: "#9e1b32",
		jersey: ["#9e1b32", "#ffffff", "#ffffff"],
	},
	APP: {
		nickname: "Mountaineers",
		color: "#23272c",
		jersey: ["#000000", "#ffcd00", "#ffffff"],
	},
	ARIZ: {
		nickname: "Wildcats",
		color: "#cc0033",
		jersey: ["#cc0033", "#003366", "#ffffff"],
	},
	ARK: {
		nickname: "Razorbacks",
		color: "#a32136",
		jersey: ["#a32136", "#ffffff", "#ffffff"],
	},
	ARMY: {
		nickname: "Black Knights",
		color: "#887a5b",
		jersey: ["#000000", "#d3bc8d", "#ffffff"],
	},
	ARST: {
		nickname: "Red Wolves",
		color: "#cc092f",
		jersey: ["#cc092f", "#000000", "#ffffff"],
	},
	ASU: {
		nickname: "Sun Devils",
		color: "#8f6f15",
		jersey: ["#ffc627", "#8c1d40", "#ffffff"],
	},
	AUB: {
		nickname: "Tigers",
		color: "#002b5c",
		jersey: ["#002b5c", "#f26522", "#ffffff"],
	},
	BALL: {
		nickname: "Cardinals",
		color: "#ba0c2f",
		jersey: ["#ba0c2f", "#ffffff", "#ffffff"],
	},
	BAY: {
		nickname: "Bears",
		color: "#154734",
		jersey: ["#154734", "#ffb81c", "#ffffff"],
	},
	BC: {
		nickname: "Eagles",
		color: "#8c2232",
		jersey: ["#8c2232", "#dbcca6", "#ffffff"],
	},
	BGSU: {
		nickname: "Falcons",
		color: "#db4500",
		jersey: ["#fd5000", "#4f2c1d", "#ffffff"],
	},
	BSU: {
		nickname: "Broncos",
		color: "#0033a0",
		jersey: ["#0033a0", "#d64309", "#ffffff"],
	},
	BUFF: {
		nickname: "Bulls",
		color: "#005bbb",
		jersey: ["#005bbb", "#ffffff", "#ffffff"],
	},
	BYU: {
		nickname: "Cougars",
		color: "#0047ba",
		jersey: ["#0047ba", "#002e5d", "#ffffff"],
	},
	CAL: {
		nickname: "Golden Bears",
		color: "#041e42",
		jersey: ["#041e42", "#ffc72c", "#ffffff"],
	},
	CCU: {
		nickname: "Chanticleers",
		color: "#006f71",
		jersey: ["#006f71", "#a27752", "#ffffff"],
	},
	CIN: {
		nickname: "Bearcats",
		color: "#e00122",
		jersey: ["#000000", "#e00122", "#ffffff"],
	},
	CLEM: {
		nickname: "Tigers",
		color: "#c55200",
		jersey: ["#f56600", "#ffffff", "#ffffff"],
	},
	CLT: {
		nickname: "49ers",
		color: "#005035",
		jersey: ["#005035", "#a49665", "#ffffff"],
	},
	CMU: {
		nickname: "Chippewas",
		color: "#4c0027",
		jersey: ["#4c0027", "#fbab18", "#ffffff"],
	},
	COLO: {
		nickname: "Buffaloes",
		color: "#857750",
		jersey: ["#cfb87c", "#000000", "#ffffff"],
	},
	CONN: {
		nickname: "Huskies",
		color: "#0c2340",
		jersey: ["#0c2340", "#a2aaad", "#ffffff"],
	},
	CSU: {
		nickname: "Rams",
		color: "#004c23",
		jersey: ["#004c23", "#c8c372", "#ffffff"],
	},
	DUKE: {
		nickname: "Blue Devils",
		color: "#00539b",
		jersey: ["#00539b", "#ffffff", "#ffffff"],
	},
	ECU: {
		nickname: "Pirates",
		color: "#582c83",
		jersey: ["#582c83", "#ffc72c", "#ffffff"],
	},
	EMU: {
		nickname: "Eagles",
		color: "#006938",
		jersey: ["#006938", "#ffffff", "#ffffff"],
	},
	FAU: {
		nickname: "Owls",
		color: "#003366",
		jersey: ["#003366", "#cc0000", "#ffffff"],
	},
	FIU: {
		nickname: "Panthers",
		color: "#091f3f",
		jersey: ["#091f3f", "#c3993f", "#ffffff"],
	},
	FLA: {
		nickname: "Gators",
		color: "#0021a5",
		jersey: ["#0021a5", "#fa4616", "#ffffff"],
	},
	FRES: {
		nickname: "Bulldogs",
		color: "#b1102b",
		jersey: ["#b1102b", "#13284c", "#ffffff"],
	},
	FSU: {
		nickname: "Seminoles",
		color: "#782f40",
		jersey: ["#782f40", "#ceb888", "#ffffff"],
	},
	GASO: {
		nickname: "Eagles",
		color: "#041e42",
		jersey: ["#041e42", "#a3aaae", "#ffffff"],
	},
	GAST: {
		nickname: "Panthers",
		color: "#0039a6",
		jersey: ["#0039a6", "#ffffff", "#ffffff"],
	},
	GT: {
		nickname: "Yellow Jackets",
		color: "#857a4f",
		jersey: ["#b3a369", "#ffffff", "#ffffff"],
	},
	HAW: {
		nickname: "Rainbow Warriors",
		color: "#005737",
		jersey: ["#005737", "#000000", "#ffffff"],
	},
	HOU: {
		nickname: "Cougars",
		color: "#c8102e",
		jersey: ["#c8102e", "#ffffff", "#ffffff"],
	},
	ILL: {
		nickname: "Fighting Illini",
		color: "#cd4c05",
		jersey: ["#ff5f05", "#13294b", "#ffffff"],
	},
	IND: {
		nickname: "Hoosiers",
		color: "#970310",
		jersey: ["#970310", "#ffffff", "#ffffff"],
	},
	IOWA: {
		nickname: "Hawkeyes",
		color: "#231f20",
		jersey: ["#231f20", "#fcd116", "#ffffff"],
	},
	ISU: {
		nickname: "Cyclones",
		color: "#ae192d",
		jersey: ["#ae192d", "#ffc72a", "#ffffff"],
	},
	KENT: {
		nickname: "Golden Flashes",
		color: "#002664",
		jersey: ["#002664", "#eaab00", "#ffffff"],
	},
	KSU: {
		nickname: "Wildcats",
		color: "#330a57",
		jersey: ["#330a57", "#e2e3e4", "#ffffff"],
	},
	KU: {
		nickname: "Jayhawks",
		color: "#0051ba",
		jersey: ["#0051ba", "#e8000d", "#ffffff"],
	},
	LIB: {
		nickname: "Flames",
		color: "#0a254e",
		jersey: ["#0a254e", "#b72025", "#ffffff"],
	},
	LOU: {
		nickname: "Cardinals",
		color: "#c9001f",
		jersey: ["#c9001f", "#ffffff", "#ffffff"],
	},
	LSU: {
		nickname: "Tigers",
		color: "#461d76",
		jersey: ["#461d76", "#fdd023", "#ffffff"],
	},
	LT: {
		nickname: "Bulldogs",
		color: "#003087",
		jersey: ["#003087", "#cb333b", "#ffffff"],
	},
	MASS: {
		nickname: "Minutemen",
		color: "#881c1c",
		jersey: ["#881c1c", "#ffffff", "#ffffff"],
	},
	MD: {
		nickname: "Terrapins",
		color: "#ce1126",
		jersey: ["#ce1126", "#ffffff", "#ffffff"],
	},
	MEM: {
		nickname: "Tigers",
		color: "#004991",
		jersey: ["#004991", "#8e908f", "#ffffff"],
	},
	MIA: {
		nickname: "Hurricanes",
		color: "#c45d1d",
		jersey: ["#f47423", "#035131", "#ffffff"],
	},
	MICH: {
		nickname: "Wolverines",
		color: "#00274c",
		jersey: ["#00274c", "#ffcb05", "#ffffff"],
	},
	MINN: {
		nickname: "Golden Gophers",
		color: "#5e0a2f",
		jersey: ["#5e0a2f", "#fab41c", "#ffffff"],
	},
	MISS: {
		nickname: "Rebels",
		color: "#13294b",
		jersey: ["#13294b", "#cf142b", "#ffffff"],
	},
	MIZ: {
		nickname: "Tigers",
		color: "#8f6f1b",
		jersey: ["#f1b82d", "#000000", "#ffffff"],
	},
	MOH: {
		nickname: "RedHawks",
		color: "#c41230",
		jersey: ["#c41230", "#ffffff", "#ffffff"],
	},
	MRSH: {
		nickname: "Thundering Herd",
		color: "#008e34",
		jersey: ["#00b140", "#000000", "#ffffff"],
	},
	MSST: {
		nickname: "Bulldogs",
		color: "#5d1725",
		jersey: ["#5d1725", "#c1c6c8", "#ffffff"],
	},
	MSU: {
		nickname: "Spartans",
		color: "#173f35",
		jersey: ["#173f35", "#ffffff", "#ffffff"],
	},
	MTSU: {
		nickname: "Blue Raiders",
		color: "#036eb7",
		jersey: ["#036eb7", "#ffffff", "#ffffff"],
	},
	NAVY: {
		nickname: "Midshipmen",
		color: "#00225b",
		jersey: ["#00225b", "#b5a67c", "#ffffff"],
	},
	NCST: {
		nickname: "Wolfpack",
		color: "#cc0000",
		jersey: ["#cc0000", "#ffffff", "#ffffff"],
	},
	ND: {
		nickname: "Fighting Irish",
		color: "#062340",
		jersey: ["#062340", "#c99700", "#ffffff"],
	},
	NEB: {
		nickname: "Cornhuskers",
		color: "#e31937",
		jersey: ["#e31937", "#ffffff", "#ffffff"],
	},
	NEV: {
		nickname: "Wolf Pack",
		color: "#041e42",
		jersey: ["#041e42", "#8a8d8f", "#ffffff"],
	},
	NIU: {
		nickname: "Huskies",
		color: "#c8102e",
		jersey: ["#c8102e", "#000000", "#ffffff"],
	},
	NMSU: {
		nickname: "Aggies",
		color: "#7e141b",
		jersey: ["#7e141b", "#231f20", "#ffffff"],
	},
	NW: {
		nickname: "Wildcats",
		color: "#492f92",
		jersey: ["#492f92", "#ffffff", "#ffffff"],
	},
	ODU: {
		nickname: "Monarchs",
		color: "#003768",
		jersey: ["#003768", "#a1d2f1", "#ffffff"],
	},
	OHIO: {
		nickname: "Bobcats",
		color: "#154734",
		jersey: ["#154734", "#ffffff", "#ffffff"],
	},
	OKST: {
		nickname: "Cowboys",
		color: "#cc4a00",
		jersey: ["#fe5c00", "#000000", "#ffffff"],
	},
	ORE: {
		nickname: "Ducks",
		color: "#008946",
		jersey: ["#00934b", "#fff41b", "#ffffff"],
	},
	ORST: {
		nickname: "Beavers",
		color: "#dc4405",
		jersey: ["#dc4405", "#000000", "#ffffff"],
	},
	OSU: {
		nickname: "Buckeyes",
		color: "#ba0c2f",
		jersey: ["#ba0c2f", "#a8adb4", "#ffffff"],
	},
	OU: {
		nickname: "Sooners",
		color: "#990000",
		jersey: ["#990000", "#ffffff", "#ffffff"],
	},
	PITT: {
		nickname: "Panthers",
		color: "#003594",
		jersey: ["#003594", "#ffb81c", "#ffffff"],
	},
	PSU: {
		nickname: "Nittany Lions",
		color: "#061440",
		jersey: ["#061440", "#ffffff", "#ffffff"],
	},
	PUR: {
		nickname: "Boilermakers",
		color: "#857757",
		jersey: ["#ceb888", "#000000", "#ffffff"],
	},
	RICE: {
		nickname: "Owls",
		color: "#00205b",
		jersey: ["#00205b", "#c1c6c8", "#ffffff"],
	},
	RUTG: {
		nickname: "Scarlet Knights",
		color: "#ce0e2d",
		jersey: ["#ce0e2d", "#ffffff", "#ffffff"],
	},
	SC: {
		nickname: "Gamecocks",
		color: "#73000a",
		jersey: ["#73000a", "#000000", "#ffffff"],
	},
	SDSU: {
		nickname: "Aztecs",
		color: "#a6192e",
		jersey: ["#a6192e", "#000000", "#ffffff"],
	},
	SJSU: {
		nickname: "Spartans",
		color: "#0038a8",
		jersey: ["#0038a8", "#ffb81a", "#ffffff"],
	},
	SMU: {
		nickname: "Mustangs",
		color: "#a80000",
		jersey: ["#a80000", "#0033a1", "#ffffff"],
	},
	STAN: {
		nickname: "Cardinal",
		color: "#8c1515",
		jersey: ["#8c1515", "#ffffff", "#ffffff"],
	},
	SYR: {
		nickname: "Orange",
		color: "#000e54",
		jersey: ["#000e54", "#ff431b", "#ffffff"],
	},
	TAMU: {
		nickname: "Aggies",
		color: "#500000",
		jersey: ["#500000", "#ffffff", "#ffffff"],
	},
	TCU: {
		nickname: "Horned Frogs",
		color: "#4d1979",
		jersey: ["#4d1979", "#ffffff", "#ffffff"],
	},
	TEM: {
		nickname: "Owls",
		color: "#a41e35",
		jersey: ["#a41e35", "#ffffff", "#ffffff"],
	},
	TENN: {
		nickname: "Volunteers",
		color: "#bf6200",
		jersey: ["#ff8200", "#ffffff", "#ffffff"],
	},
	TEX: {
		nickname: "Longhorns",
		color: "#af5c37",
		jersey: ["#af5c37", "#ffffff", "#ffffff"],
	},
	TLSA: {
		nickname: "Golden Hurricane",
		color: "#003595",
		jersey: ["#003595", "#d0b787", "#ffffff"],
	},
	TOL: {
		nickname: "Rockets",
		color: "#0b2240",
		jersey: ["#0b2240", "#ffcd00", "#ffffff"],
	},
	TROY: {
		nickname: "Trojans",
		color: "#862633",
		jersey: ["#862633", "#b1b1b1", "#ffffff"],
	},
	TTU: {
		nickname: "Red Raiders",
		color: "#da291c",
		jersey: ["#da291c", "#000000", "#ffffff"],
	},
	TULN: {
		nickname: "Green Wave",
		color: "#006747",
		jersey: ["#006747", "#418fde", "#ffffff"],
	},
	TXST: {
		nickname: "Bobcats",
		color: "#501214",
		jersey: ["#501214", "#6a5638", "#ffffff"],
	},
	UAB: {
		nickname: "Blazers",
		color: "#1a5632",
		jersey: ["#1a5632", "#fdb913", "#ffffff"],
	},
	UCF: {
		nickname: "Knights",
		color: "#86794f",
		jersey: ["#000000", "#b4a169", "#ffffff"],
	},
	UCLA: {
		nickname: "Bruins",
		color: "#2774ae",
		jersey: ["#2774ae", "#f2a900", "#ffffff"],
	},
	UGA: {
		nickname: "Bulldogs",
		color: "#ba0c2f",
		jersey: ["#ba0c2f", "#2c2a29", "#ffffff"],
	},
	UK: {
		nickname: "Wildcats",
		color: "#0033a0",
		jersey: ["#0033a0", "#ffffff", "#ffffff"],
	},
	ULL: {
		nickname: "Ragin' Cajuns",
		color: "#ce181e",
		jersey: ["#ce181e", "#000000", "#ffffff"],
	},
	ULM: {
		nickname: "Warhawks",
		color: "#840029",
		jersey: ["#840029", "#fdb913", "#ffffff"],
	},
	UNC: {
		nickname: "Tar Heels",
		color: "#567a93",
		jersey: ["#7bafd4", "#13294b", "#ffffff"],
	},
	UNLV: {
		nickname: "Rebels",
		color: "#cf0a2c",
		jersey: ["#cf0a2c", "#cac8c8", "#ffffff"],
	},
	UNM: {
		nickname: "Lobos",
		color: "#ba0c2f",
		jersey: ["#ba0c2f", "#a7a8aa", "#ffffff"],
	},
	UNT: {
		nickname: "Mean Green",
		color: "#068f33",
		jersey: ["#068f33", "#ffffff", "#ffffff"],
	},
	USA: {
		nickname: "Jaguars",
		color: "#00205b",
		jersey: ["#00205b", "#bf0d3e", "#ffffff"],
	},
	USC: {
		nickname: "Trojans",
		color: "#9d2235",
		jersey: ["#9d2235", "#ffc72c", "#ffffff"],
	},
	USF: {
		nickname: "Bulls",
		color: "#006747",
		jersey: ["#006747", "#cfc493", "#ffffff"],
	},
	USM: {
		nickname: "Golden Eagles",
		color: "#8f7019",
		jersey: ["#ffc72c", "#231f20", "#ffffff"],
	},
	USU: {
		nickname: "Aggies",
		color: "#0f2439",
		jersey: ["#0f2439", "#ffffff", "#ffffff"],
	},
	UTAH: {
		nickname: "Utes",
		color: "#be0000",
		jersey: ["#be0000", "#ffffff", "#ffffff"],
	},
	UTEP: {
		nickname: "Miners",
		color: "#bf6200",
		jersey: ["#ff8200", "#041e42", "#ffffff"],
	},
	UTSA: {
		nickname: "Roadrunners",
		color: "#0c2340",
		jersey: ["#0c2340", "#f15a22", "#ffffff"],
	},
	UVA: {
		nickname: "Cavaliers",
		color: "#232d4b",
		jersey: ["#232d4b", "#f84c1e", "#ffffff"],
	},
	VAN: {
		nickname: "Commodores",
		color: "#857149",
		jersey: ["#000000", "#cfae70", "#ffffff"],
	},
	VT: {
		nickname: "Hokies",
		color: "#6a2c3e",
		jersey: ["#6a2c3e", "#cf4520", "#ffffff"],
	},
	WAKE: {
		nickname: "Demon Deacons",
		color: "#857757",
		jersey: ["#ceb888", "#2c2a29", "#ffffff"],
	},
	WASH: {
		nickname: "Huskies",
		color: "#33006f",
		jersey: ["#33006f", "#e8d3a2", "#ffffff"],
	},
	WIS: {
		nickname: "Badgers",
		color: "#a00000",
		jersey: ["#a00000", "#ffffff", "#ffffff"],
	},
	WKU: {
		nickname: "Hilltoppers",
		color: "#e13a3e",
		jersey: ["#e13a3e", "#ffffff", "#ffffff"],
	},
	WMU: {
		nickname: "Broncos",
		color: "#532e1f",
		jersey: ["#532e1f", "#f1c500", "#ffffff"],
	},
	WSU: {
		nickname: "Cougars",
		color: "#a60f2d",
		jersey: ["#a60f2d", "#4d4d4d", "#ffffff"],
	},
	WVU: {
		nickname: "Mountaineers",
		color: "#996e00",
		jersey: ["#eaaa00", "#002855", "#ffffff"],
	},
	WYO: {
		nickname: "Cowboys",
		color: "#492f24",
		jersey: ["#492f24", "#ffc425", "#ffffff"],
	},
};

export const collegeLogoURL = (abbrev: string) =>
	COLLEGE_IDENTITY[abbrev] ? `/img/college/${abbrev}.png` : undefined;
