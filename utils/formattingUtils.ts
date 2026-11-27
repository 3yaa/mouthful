import { MediaStatus } from "@/types/media";

// completed date
export const formatDateMedium = (value: string | Date): string =>
	(value instanceof Date ? value : new Date(value)).toLocaleDateString(
		"en-US",
		{ month: "short", day: "numeric", year: "numeric" },
	);

export const formatDateShort = (value?: string | Date | null): string => {
	if (!value) return "";
	const date = value instanceof Date ? value : new Date(value);
	return date.toLocaleDateString("en-US", {
		day: "numeric",
		month: "numeric",
		year: "2-digit",
	});
};

// "manga" is its own plural
export const pluralOf = (mediaType: string) =>
	mediaType === "manga" ? mediaType : `${mediaType}s`;

// credits are stored as , jointed
export const splitCredits = (value: unknown): string[] =>
	String(value ?? "")
		.split(",")
		.map((name) => name.trim())
		.filter(Boolean);

// anime release year
const AIR_SEASONS = ["Winter", "Spring", "Summer", "Fall"];
export const airSeasonLabel = (startDate?: string | null) => {
	if (!startDate) return null;
	const [y, m] = startDate.split("-");
	const year = Number(y);
	if (!year) return null;
	const month = Number(m);
	if (!month || month < 1 || month > 12) return String(year);
	return `${AIR_SEASONS[Math.floor((month - 1) / 3)]} ${year}`;
};

// negative years are BC
export const yearLabel = (year?: number | null) =>
	year == null ? null : year < 0 ? `${-year} BC` : year;

// bootleg fix for games status -- FIX LATER
const STATUS_LABELS: Partial<Record<MediaStatus, string>> = {
	Playing: "Soon to Finish",
};

// stats bar | listing status filters | status dropdowns
export const statusLabel = (status: string) =>
	STATUS_LABELS[status as MediaStatus] ?? status;

const GENRE_SHORT: Record<string, string> = { "Science Fiction": "Sci-fi" };
export const genreLineOf = (genres?: string[] | null) =>
	(genres ?? [])
		.slice(0, 2)
		.map((g) => GENRE_SHORT[g] ?? g)
		.join("/");
