import creatorProfiles from './data/creator-profiles.json';
import gallery from './data/gallery.generated.json';
import { sumMetric } from './gallery';
import type { CreatorProfile, GalleryData, Platform, Video } from './types';

export const data = gallery as GalleryData;
const profiles = creatorProfiles as CreatorProfile[];
const profileBySourceName = new Map(profiles.map((profile) => [profile.sourceName, profile]));
const platformNames: Record<Platform, string> = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  twitter: 'X / Twitter',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  threads: 'Threads',
  other: 'Open post',
};

export function platformName(platform: Platform) {
  return platformNames[platform];
}

export function thumbnailUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

export function creatorProfile(creator: string) {
  return profileBySourceName.get(creator);
}

export function creatorName(creator: string) {
  return creatorProfile(creator)?.name ?? creator;
}

export function creatorHandleText(creator: string) {
  const profile = creatorProfile(creator);
  return profile?.displayHandle ?? profile?.handle ?? creator;
}

export function creatorHandle(creator: string) {
  return creatorProfile(creator)?.handle ? `@${creatorHandleText(creator)}` : creator;
}

export function creatorPath(creator: string) {
  return `#/creators/${encodeURIComponent(creator)}`;
}

export function videoCreators(video: Video) {
  return video.featuredCreators ?? [video.creator];
}

export function postingCreators(video: Video) {
  return [...new Set(video.posts.flatMap((post) => (
    post.postingCreators?.length ? post.postingCreators : [post.creator]
  )))];
}


// The catalog changes only when the site is rebuilt.
const creators = [...new Set(data.videos.flatMap(videoCreators))].sort();
export const filterCreators = [...new Set(data.videos.flatMap(postingCreators))].sort();
export const roles = [...new Set(data.videos.flatMap(video => video.roles))].sort();

export const creatorSummaries = creators.map((item) => {
  const videos = data.videos.filter((video) => videoCreators(video).includes(item));
  return {
    creator: item,
    videos,
    roles: [...new Set(videos.flatMap((video) => video.roles))],
    views: sumMetric(videos, 'views'),
  };
}).sort((a, b) => (b.views ?? -1) - (a.views ?? -1)
  || b.videos.length - a.videos.length);

const posts = data.videos.flatMap(video => video.posts);
export const platformStats = Object.keys(platformNames).map((platform) => {
  const uploads = posts.filter(post => post.platform === platform);
  return {
    platform: platform as Platform,
    views: sumMetric(uploads, 'views'),
    likes: sumMetric(uploads, 'likes'),
  };
}).filter(item => item.views !== null || item.likes !== null);

export const totalViews = sumMetric(data.videos, 'views');
export const totalLikes = sumMetric(data.videos, 'likes');
