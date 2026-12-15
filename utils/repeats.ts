import { BaseMediaProps } from "@/types/media";
import { Score } from "@/lib/tierConfig";

type Repeats = Pick<
	BaseMediaProps,
	"repeatCount" | "repeatDates" | "repeatScores"
>;
export type RepeatRow = Repeats &
	Partial<
		Pick<BaseMediaProps, "status" | "dateCompleted" | "finishScore">
	> & {
		score?: Score | null;
	};

// what one more time through is called
export const REPEATS_NAME: Record<string, string> = {
	movie: "Rewatches",
	show: "Rewatches",
	book: "Rereads",
	manga: "Rereads",
	game: "Replays",
};

// never more dates than repeats
export const datedRepeatsOf = ({
	repeatCount = 0,
	repeatDates = [],
}: Repeats) => repeatDates.slice(Math.max(0, repeatDates.length - repeatCount));

// one per dated repeat
export const repeatScoresOf = (item: Repeats): (number | null)[] => {
	const dated = datedRepeatsOf(item).length;
	const kept = dated ? (item.repeatScores ?? []).slice(-dated) : [];
	return [...Array<null>(dated - kept.length).fill(null), ...kept];
};

const muOf = (score?: Score | null) => score?.mu ?? null;

// dates belong to the latest repeats, so -1 drops the newest one
export const repeatsTo = (
	item: RepeatRow,
	next: number,
): Required<Repeats> & Pick<RepeatRow, "finishScore"> => {
	const count = item.repeatCount ?? 0;
	const dated = datedRepeatsOf(item);
	const scores = repeatScoresOf(item);
	// a title finished before finish scores were kept: until its first repeat, its score is still what that first time ended on
	const finish =
		!count && item.finishScore == null && item.status === "Completed"
			? { finishScore: muOf(item.score) }
			: {};
	if (next > count)
		return {
			...finish,
			repeatCount: next,
			repeatDates: [
				...dated,
				...Array<string>(next - count).fill(new Date().toISOString()),
			],
			repeatScores: [
				...scores,
				...Array<number | null>(next - count).fill(muOf(item.score)),
			],
		};
	const left = Math.max(0, dated.length - (count - next));
	return {
		repeatCount: next,
		repeatDates: dated.slice(0, left),
		repeatScores: scores.slice(0, left),
	};
};

export const latestRepeatOf = (item: Repeats) =>
	datedRepeatsOf(item).at(-1) ?? null;

// a day ends at 4am, not midnight
const DAY_ENDS_AT = 4;
const dayOf = (at: Date | string) => {
	const wall = new Date(at);
	wall.setHours(wall.getHours() - DAY_ENDS_AT);
	return wall.toDateString();
};
// so one logged just before 4am still gets time to be rated
const MIN_FOLLOW_MS = 3 * 60 * 60 * 1000;

// a score saved this soon after a finish or repeat was logged is also what that one ended on
const stillOpen = (loggedAt: Date | string, now: Date) =>
	dayOf(loggedAt) === dayOf(now) ||
	now.getTime() - new Date(loggedAt).getTime() < MIN_FOLLOW_MS;

// the finish and the latest repeat each settle on the score they hold when their day ends (4am, or 3 hours after logging if later)
export const settleScores = <U extends Partial<RepeatRow>>(
	row: RepeatRow,
	updates: U,
	now = new Date(),
): U => {
	const next = { ...row, ...updates };
	const settled: Partial<RepeatRow> = {};
	// finishing takes the score as it stands; un-finishing drops it with the date
	if (updates.dateCompleted !== undefined)
		settled.finishScore = updates.dateCompleted ? muOf(next.score) : null;
	if (updates.score !== undefined) {
		if (
			settled.finishScore === undefined &&
			updates.finishScore === undefined &&
			next.status === "Completed" &&
			next.dateCompleted &&
			stillOpen(next.dateCompleted, now)
		)
			settled.finishScore = muOf(updates.score);
		const latest = latestRepeatOf(next);
		if (latest && stillOpen(latest, now)) {
			const scores = repeatScoresOf(next);
			scores[scores.length - 1] = muOf(updates.score);
			settled.repeatScores = scores;
		}
	}
	return { ...updates, ...settled };
};
