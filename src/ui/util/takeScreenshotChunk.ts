import html2canvas from "html2canvas";
import { GAME_ACRONYM, GAME_NAME } from "../../common/constants.ts";
import { showNotification } from "./showNotification.ts";
import { getLogoSpinnerUrl } from "../../common/logoSpinners.ts";

// The logo is an animated sprite sheet (a row of square frames, see
// tools/logo-spinners/render/renderSpinner.ts), which html2canvas doesn't draw
// correctly. So make a static SVG of just the first frame.
const getLogoFirstFrame = async () => {
	const response = await fetch(getLogoSpinnerUrl(false));
	let svg = await response.text();

	// Frames are square, so the first one is as wide as the sheet is tall
	const viewBoxRegex = /viewBox="0 0 [\d.]+ ([\d.]+)"/;
	if (!viewBoxRegex.test(svg)) {
		throw new Error("Unexpected logo SVG format");
	}
	svg = svg.replace(viewBoxRegex, 'viewBox="0 0 $1 $1" width="18" height="18"');

	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const downloadBlob = (blob: Blob, filename: string) => {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
};

const takeScreenshotChunk = async () => {
	const theme = window.getTheme();

	const contentEl = document.getElementById("actual-actual-content");
	if (!contentEl) {
		throw new Error("Missing DOM element #actual-actual-content");
	}

	const logo = document.querySelector(
		".shell-brand .logo-spinner img, .navbar-brand .logo-spinner img",
	);
	if (!(logo instanceof HTMLImageElement)) {
		throw new Error("Should never happen");
	}
	const logoSrc = await getLogoFirstFrame();

	// Add watermark
	contentEl.style.display = "inline-block";
	const watermark = document.createElement("div");
	const logoHTML = `<img src="${logoSrc}" width="18" height="18"> `;
	watermark.innerHTML = `<nav class="navbar navbar-light bg-light rounded-3 px-3"><a class="navbar-brand me-auto" href="#">${logoHTML}${GAME_NAME}</a></nav>
	<nav class="navbar navbar-border navbar-light mb-2 px-0"><h1 class="mb-0"></h1></nav>`;
	const titleEl = watermark.querySelector("h1");
	if (!titleEl) {
		throw new Error("Should never happen");
	}
	titleEl.textContent = document.title;
	contentEl.insertBefore(watermark, contentEl.firstChild);
	contentEl.style.padding = "8px";

	// Add notifications
	const notificationsRaw = document.querySelector(".notification-container");
	if (!(notificationsRaw instanceof HTMLElement)) {
		throw new Error("Should never happen");
	}
	// Type cast due to https://github.com/microsoft/TypeScript/issues/283
	const notifications = notificationsRaw.cloneNode(true) as HTMLElement;
	notifications.classList.remove("notification-container");
	for (let i = 0; i < notifications.childNodes.length; i++) {
		// Otherwise screeenshot is taken before fade in is complete
		const el = notifications.children[0];
		if (el) {
			el.classList.remove("notification-fadein");
		}
	}
	contentEl.append(notifications);

	window.scrollTo(0, 0);

	const cleanup = () => {
		// Remove watermark
		contentEl.style.display = "";
		contentEl.removeChild(watermark);
		contentEl.style.padding = "";

		// Remove notifications
		contentEl.removeChild(notifications);
	};

	let canvas;
	try {
		canvas = await html2canvas(contentEl, {
			backgroundColor: theme === "dark" ? "#212529" : "#fff",
		});
	} catch (error) {
		cleanup();

		showNotification({
			type: "error",
			text: `Error taking screenshot: ${error.message}`,
		});

		return;
	}

	cleanup();

	try {
		const blob = await new Promise<Blob>((resolve, reject) => {
			canvas.toBlob((blob) => {
				if (blob) {
					resolve(blob);
				} else {
					reject(new Error("Could not create blob"));
				}
			});
		});

		downloadBlob(blob, `${GAME_ACRONYM}_screenshot.png`);

		showNotification({
			type: "screenshot",
			text: "Your screenshot was saved to your downloads.",
			persistent: false,
			extraClass: "notification-primary",
		});
	} catch (error) {
		console.log(error);
		showNotification({
			type: "error",
			text: `Error saving screenshot: ${error.message}`,
		});
	}
};

export default takeScreenshotChunk;
