import {
	BaseMediaProps,
	ColumnConfig,
	MediaCoverProps,
	SeriesMediaProps,
	SeriesProps,
} from "./media";
import { yearLabel } from "@/utils/formattingUtils";

export const DIFF_COLUMNS_BOOK: [
	ColumnConfig<BookProps>,
	ColumnConfig<BookProps>,
] = [
	{ label: "Author", sortKey: "author", getValue: (b) => b.author },
	{
		label: "Published",
		sortKey: "datePublished",
		getValue: (b) => yearLabel(b.datePublished),
		sortValue: (b) => b.datePublished,
	},
];

export interface BookProps extends BaseMediaProps, SeriesMediaProps {
	status: "Reading" | "Want to Read" | "Completed" | "Dropped";
	key: string;
	author: string;
	datePublished: number;
	cover: MediaCoverProps;
	timeSpent?: number | null;
	rating: number;
}

export interface BookAPIProps {
	key: string;
	title: string;
	subtitle: string | null;
	author_name: string[];
	first_publish_year: number | null;
	time_spent: number | null;
	rating: number | null;
	covers: MediaCoverProps[];
	series: SeriesProps[];
}

// lightweight candidate shape for the multi-result picker
export interface BookSearchResult {
	key: string;
	title: string;
	author_name: string[];
	first_publish_year: number | null;
	cover_url: string | null;
	isDuplicate: boolean;
}
