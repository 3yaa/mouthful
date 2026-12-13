"use client";
import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import { useCrossList } from "@/hooks/useCrossList";
import { useSeriesJump } from "@/hooks/useSeriesJump";
import { ownedMovieOf } from "@/utils/mediaMatch";
import { MOVIE_LIST, SHOW_LIST } from "@/hooks/mediaLists";
import {
	isBattleReady,
	withPartPatch,
	type PartPatch,
} from "@/app/shows/utils/animePartMarks";
import { chainIdsOf } from "@/app/shows/utils/slotRef";
import type {
	ShowProps,
	ShowTargetProps,
	SeasonalAnimeProps,
} from "@/types/show";
import type { MovieProps } from "@/types/movie";
import type { SeriesJumpProps } from "@/types/media";
import { AddShow } from "@/app/shows/AddShow";
import { ShowDetails as ShowDetailsModal } from "@/app/shows/ShowDetailsHub";
import { AddMovie } from "@/app/movies/AddMovie";
import { MovieDetails } from "@/app/movies/MovieDetailsHub";

// load score dynamically
const ScoreBattlerHub = dynamic(
	() =>
		import("@/app/views/mediaDetails/shared/scoreBattler/ScoreBattlerHub").then(
			(m) => m.ScoreBattlerHub,
		),
	{ ssr: false },
);

const isMovie = (anime: SeasonalAnimeProps) => anime.format === "MOVIE";

const startYearOf = (date: string | null) =>
	date ? Number(date.slice(0, 4)) : null;

export function useDiscoverLists() {
	const [openShowId, setOpenShowId] = useState<number | null>(null);
	const [openMovieId, setOpenMovieId] = useState<number | null>(null);
	const [showTarget, setShowTarget] = useState<ShowTargetProps | null>(null);
	const [movieTarget, setMovieTarget] = useState<SeriesJumpProps | null>(
		null,
	);
	//
	const shows = useCrossList<ShowProps>(SHOW_LIST);
	// same pool the shows hub battles against
	const showPool = useMemo(
		() => shows.items.filter(isBattleReady),
		[shows.items],
	);
	const movies = useCrossList<MovieProps>(MOVIE_LIST);
	const openShow =
		openShowId != null
			? (shows.items.find((s) => s.id === openShowId) ?? null)
			: null;
	const openMovie =
		openMovieId != null
			? (movies.items.find((m) => m.id === openMovieId) ?? null)
			: null;

	// every part of an owned chain
	const showByAnilist = useMemo(() => {
		const owners = new Map<number, ShowProps>();
		for (const show of shows.items)
			for (const id of chainIdsOf(show)) owners.set(id, show);
		return owners;
	}, [shows.items]);

	const showOfTmdb = (tmdbId?: string | null) =>
		tmdbId ? shows.items.find((s) => s.tmdbId === tmdbId) : undefined;

	const movieOf = (tmdbId?: string | null, imdbId?: string | null) =>
		movies.items.find(
			(m) =>
				(!!tmdbId && m.tmdbId === tmdbId) ||
				(!!imdbId && m.imdbId === imdbId),
		);

	const ownedOfAnime = (anime: SeasonalAnimeProps) =>
		(isMovie(anime)
			? movieOf(anime.tmdbId, anime.imdbId)
			: showOfTmdb(anime.tmdbId)) ?? showByAnilist.get(anime.anilistId);

	const openAnime = (anime: SeasonalAnimeProps) => {
		const movie = isMovie(anime)
			? movieOf(anime.tmdbId, anime.imdbId)
			: undefined;
		const show = isMovie(anime)
			? showByAnilist.get(anime.anilistId)
			: ownedOfAnime(anime);
		if (movie) return setOpenMovieId(movie.id);
		if (show) return setOpenShowId(show.id);
		if (isMovie(anime))
			return setMovieTarget({ title: anime.title, id: anime.tmdbId });
		setShowTarget({
			title: anime.title,
			tmdbId: anime.tmdbId,
			anime: true,
			// a sequel's year is not its show's
			year:
				anime.tmdbId || anime.sequel
					? null
					: startYearOf(anime.startDate),
		});
	};

	const openShowCard = (card: { tmdbId: string; title: string }) => {
		const owned = showOfTmdb(card.tmdbId);
		if (owned) setOpenShowId(owned.id);
		else setShowTarget({ title: card.title, tmdbId: card.tmdbId });
	};

	const openMovieCard = (card: {
		tmdbId: string;
		title: string;
		imdbId?: string | null;
	}) => {
		const owned = movieOf(card.tmdbId, card.imdbId);
		if (owned) setOpenMovieId(owned.id);
		else setMovieTarget({ title: card.title, id: card.tmdbId });
	};

	// a prequel/sequel off either movie card swaps it for the other
	const movieSeries = useSeriesJump({
		items: movies.items,
		idOf: (movie) => movie.tmdbId,
		saveSeries: (id, series) => movies.update(id, { series }, true),
		openOwned: (movie) => {
			setMovieTarget(null);
			setOpenMovieId(movie.id);
		},
		openAdd: (jump) => {
			setOpenMovieId(null);
			setMovieTarget(jump);
		},
	});

	const onShowUpdate = (
		id: number,
		updates?: Partial<ShowProps>,
		shouldDelete?: boolean,
	) => {
		if (shouldDelete) setOpenShowId(null);
		shows.handleUpdates(id, updates, shouldDelete);
	};
	const onShowUpdatePart = (
		showId: number,
		anilistId: number,
		patch: PartPatch,
		indirect?: boolean,
	) =>
		shows.updatePart(
			showId,
			anilistId,
			patch,
			(item) => withPartPatch(item, anilistId, patch),
			indirect,
		);

	const modals = (
		<>
			{openShow && (
				<ShowDetailsModal
					show={openShow}
					onClose={() => setOpenShowId(null)}
					onShowRefresh={shows.handleRefresh}
					onMovieRefresh={movies.handleRefresh}
					onUpdate={onShowUpdate}
					onRefresh={(meta) => shows.handleRefresh(openShow.id, meta)}
					onUpdatePart={onShowUpdatePart}
					existingShows={shows.items}
					onAddWork={shows.handleAdd}
					existingMovies={movies.items}
					onMovieUpdate={movies.handleUpdates}
					onAddMovie={movies.handleAdd}
				/>
			)}

			{openMovie && (
				<MovieDetails
					movie={openMovie}
					onClose={() => setOpenMovieId(null)}
					onShowRefresh={shows.handleRefresh}
					onMovieRefresh={movies.handleRefresh}
					onUpdate={movies.handleUpdates}
					onRefresh={(meta) =>
						movies.handleRefresh(openMovie.id, meta)
					}
					existingMovies={movies.items}
					onAddWork={movies.handleAdd}
					existingShows={shows.items}
					onShowUpdate={onShowUpdate}
					onShowUpdatePart={onShowUpdatePart}
					onAddShow={shows.handleAdd}
					showSequelPrequel={movieSeries.jump}
					isInList={movieSeries.isInList}
				/>
			)}

			{showTarget && (
				<AddShow
					isOpen={true}
					targetFromAbove={showTarget}
					onClose={() => setShowTarget(null)}
					onShowRefresh={shows.handleRefresh}
					onMovieRefresh={movies.handleRefresh}
					onDuplicate={(dup) => {
						const owned = showOfTmdb(dup.tmdbId);
						if (!owned) return false;
						setShowTarget(null);
						setOpenShowId(owned.id);
						return true;
					}}
					existingShows={shows.items}
					onAddWork={shows.handleAdd}
					existingMovies={movies.items}
					onMovieUpdate={movies.handleUpdates}
					onAddMovie={movies.handleAdd}
					onAddShow={async (s) => {
						const added = await shows.handleAdd(s);
						if (added) setOpenShowId(added.id);
					}}
				/>
			)}

			{movieTarget && (
				<AddMovie
					isOpen={true}
					targetFromAbove={movieTarget}
					onClose={() => setMovieTarget(null)}
					onShowRefresh={shows.handleRefresh}
					onMovieRefresh={movies.handleRefresh}
					onDuplicate={(dup) => {
						const owned = ownedMovieOf(movies.items, dup);
						if (!owned) return false;
						setMovieTarget(null);
						setOpenMovieId(owned.id);
						return true;
					}}
					// the film is a part of an anime chain
					onAnimeChain={(found) => {
						setMovieTarget(null);
						setShowTarget({
							title: found.showTitle ?? movieTarget.title,
							tmdbId: found.tmdbId,
							anime: true,
						});
					}}
					existingMovies={movies.items}
					onAddWork={movies.handleAdd}
					existingShows={shows.items}
					onShowUpdate={onShowUpdate}
					onShowUpdatePart={onShowUpdatePart}
					onAddShow={shows.handleAdd}
					onSeriesNav={movieSeries.jump}
					isInList={movieSeries.isInList}
					onAddMovie={async (m) => {
						const added = await movies.handleAdd(m);
						if (added) setOpenMovieId(added.id);
					}}
				/>
			)}

			{/* SCORE BATTLERS */}
			<AnimatePresence>
				{shows.battle && (
					<ScoreBattlerHub
						key="show-battler"
						mediaType="show"
						items={showPool}
						initialScore={shows.battle.score}
						selectedItem={shows.battle.item}
						onClose={shows.closeBattle}
						onScoreFinal={shows.finishBattle}
						onOpponentUpdate={shows.handleOpponentUpdate}
					/>
				)}
			</AnimatePresence>
			<AnimatePresence>
				{movies.battle && (
					<ScoreBattlerHub
						key="movie-battler"
						mediaType="movie"
						items={movies.items}
						initialScore={movies.battle.score}
						selectedItem={movies.battle.item}
						onClose={movies.closeBattle}
						onScoreFinal={movies.finishBattle}
						onOpponentUpdate={movies.handleOpponentUpdate}
					/>
				)}
			</AnimatePresence>
		</>
	);

	return {
		showOfTmdb,
		movieOf,
		ownedOfAnime,
		openAnime,
		openShowCard,
		openMovieCard,
		modals,
	};
}
