// mirrors mouthful-server utils/recentActivity.js
const ACTIVITY = [
	"status",
	"dateCompleted",
	"repeatCount",
	"curSeasonIndex",
	"curEpisode",
	"curChapter",
];

type Row = {
	id: number;
	status: string;
	score?: unknown;
	lastUpdated?: Date | string | null;
};

// a score counts only when it appears or is cleared
export const isActivity = (row: Row, updates: Record<string, unknown>) =>
	ACTIVITY.some((field) => updates[field] !== undefined) ||
	(updates.score !== undefined &&
		(row.score == null) !== (updates.score === null));

// the server's ORDER BY: status group, then newest activity, then newest id
export const sortRows = <T extends Row>(
	rows: T[],
	statusOrder: Record<string, number>,
): T[] =>
	rows
		.map((row) => ({
			row,
			group: statusOrder[row.status] ?? 999,
			at: new Date(row.lastUpdated ?? 0).getTime() || 0,
		}))
		.sort((a, b) => a.group - b.group || b.at - a.at || b.row.id - a.row.id)
		.map(({ row }) => row);
