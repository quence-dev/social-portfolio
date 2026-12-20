import type { EditorVideo, Shoot } from './types';

export function matchesShoot(
  shoot: Shoot & { linked: EditorVideo[] }, creator: string, query: string,
) {
  if (creator && shoot.who !== creator) return false;
  return !query || [
    shoot.who, shoot.actors, shoot.where, shoot.note, shoot.sponsors, shoot.date,
    ...shoot.linked.flatMap(video => [
      video.videoId, video.shared?.appearances ?? '', ...video.sponsors,
    ]),
  ].some(value => value.toLowerCase().includes(query));
}
