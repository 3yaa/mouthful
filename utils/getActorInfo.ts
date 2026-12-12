export type CastMember = {
	id: number;
	name: string;
	character: string;
	profile_path: string | null;
};

export type ActorWork = {
	id: number;
	title: string;
	poster_path: string | null;
	media_type: string;
	popularity: number;
	date: string;
};

export const CREW_ROLES = ["director", "cinematographer", "composer"] as const;
export type CrewRole = (typeof CREW_ROLES)[number];
export type CrewCredit = { role: CrewRole; people: CastMember[] };

import type { AuthFetch } from "@/app/auth/hooks/useAuthFetch";

// creators rides like directors from movie does
export async function fetchShowCast(
	tmdbId: number,
	authFetch: AuthFetch,
): Promise<{ cast: CastMember[]; creators: CastMember[] }> {
	const res = await authFetch(`/api/show-cast?tmdbId=${tmdbId}`);
	const data = await res.json();
	return { cast: data.cast ?? [], creators: data.creators ?? [] };
}

// cast plus the crew roles
export async function fetchMovieCredits(
	tmdbId: string,
	authFetch: AuthFetch,
): Promise<{
	cast: CastMember[];
	directors: CastMember[];
	crew: CrewCredit[];
}> {
	const res = await authFetch(`/api/movie-cast?tmdbId=${tmdbId}`);
	const data = await res.json();
	const people: Record<CrewRole, CastMember[]> = {
		director: data.directors ?? [],
		cinematographer: data.cinematographers ?? [],
		composer: data.composers ?? [],
	};
	return {
		cast: data.cast ?? [],
		directors: people.director,
		crew: CREW_ROLES.map((role) => ({ role, people: people[role] })).filter(
			(c) => c.people.length,
		),
	};
}

export async function fetchActorWorks(
	actorId: number,
	authFetch: AuthFetch,
	role?: CrewRole | "creator",
): Promise<ActorWork[]> {
	const res = await authFetch(
		`/api/actor-works?actorId=${actorId}${role ? `&role=${role}` : ""}`,
	);
	const data = await res.json();
	return data.works;
}
