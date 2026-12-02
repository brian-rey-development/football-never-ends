import { getLogoSpinnerUrl } from "../../src/common/logoSpinners.ts";
import { football } from "./render/index.ts";

type Colors = Parameters<typeof football>[0]["colors"]["normal"];

const colors: { gold: Colors; normal: Colors } = {
	gold: {
		ball: "#ffd700",
		seam: "#996515",
		stripes: ["#bbbbbb", "#cccccc"],
		laceBackbone: "#996515",
		laces: "#996515",
	},
	normal: {
		ball: "#ad4700",
		seam: "#722e00",
		stripes: ["#dcdcdc", "#ffffff"],
		laceBackbone: "#ececec",
		laces: "#ffffff",
	},
};

await football({
	colors,
	filename: `public/football${getLogoSpinnerUrl(false)}`,
});
