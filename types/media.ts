import { Score } from "@/lib/tierConfig";

export const NOTE_MAX = 1000;
export type MediaStatus =
	| "Completed"
	| "Want to Read"
	| "Reading"
	| "Playing"
	| "Watching"
	| "On Hold"
	| "Want to Watch"
	| "Dropped";

// books and manga
export const isPrintMedia = (mediaType: string) =>
	mediaType === "book" || mediaType === "manga";

export type SortState<K extends string> = { type: K; order: "asc" | "desc" };

// anime among shows
export interface ListSubset {
	name: string;
	on: boolean;
	onToggle: () => void;
}

export interface ColumnConfig<T> {
	label: string;
	sortKey: string;
	getValue: (item: T) => string | number | null | undefined;
	// when the shown value does not sort ("472 BC")
	sortValue?: (item: T) => string | number | null | undefined;
}

export interface SeriesProps {
	title: string | null;
	// the source's own label for the place - not an index
	position: string | null;
	total: number | null;
	prequel: SeriesTargetProps | null;
	sequel: SeriesTargetProps | null;
}

export interface SeriesMediaProps {
	series?: SeriesProps | null;
}

export interface SeriesTargetProps {
	id?: string | null;
	title: string;
}

// the row a prequel/sequel jump left from
export interface SeriesHopProps {
	from: SeriesTargetProps;
	run: SeriesProps;
	dir: "prequel" | "sequel";
}

export interface SeriesJumpProps extends SeriesTargetProps {
	hop?: SeriesHopProps;
}

// jsonb { url, color } -- books, manga, movies and games
export interface MediaCoverProps {
	url: string;
	color: string;
	// manga only -- the storyboard page picked at add or reload
	page?: number;
}

export interface BaseMediaProps {
	id: number;
	title: string;
	status: MediaStatus;
	lastUpdated: Date;
	dateCompleted?: Date | null;
	note?: string;
	repeatCount?: number;
	// ISO stamps of the latest repeats, oldest first
	repeatDates?: string[];
	// rating mu each dated repeat ended its day on
	repeatScores?: (number | null)[];
	// rating mu the first time through ended its day on
	finishScore?: number | null;
	score: Score | null;
	// the author and dateReleased and cover i need to fix sometimes T_T
	imageUrl?: string;
	cover?: MediaCoverProps | null;
	// shows still carry a bare poster url
	posterUrl?: string;
	//
	backdropUrl?: string;
	// movie/show/game
	logoUrl?: string | null;
}

// a title a rated discover page left out -- too few votes, or none
export interface DroppedTitle {
	tmdbId: string;
	// null means imdb has no entry, missing means the lookup failed
	imdbId?: string | null;
	title: string;
	poster_url: string | null;
	imdbRating: number | null;
	votes: number | null;
}
