export type Platform = 'instagram' | 'youtube' | 'linkedin' | 'twitter' | 'tiktok' | 'facebook' | 'threads' | 'other';

export interface Post {
  postId: string;
  url: string;
  platform: Platform;
  creator: string;
  postingCreators?: string[];
  shootDate: string;
  publishDate: string | null;
  roles: string[];
  sponsors: string[];
  thumbnail: string | null;
  views: number | null;
  likes: number | null;
}

export interface ThumbnailVariant {
  url: string;
  width: number;
}

export interface Video {
  videoId: string;
  posts: Post[];
  creator: string;
  featuredCreators?: string[];
  roles: string[];
  sponsors: string[];
  thumbnail: string | null;
  thumbnailVariants?: ThumbnailVariant[];
  publishDate: string | null;
  shootDate: string;
  views: number | null;
  likes: number | null;
}

export interface GalleryData {
  refreshedAt: string | null;
  postCount: number;
  metricCoverage: { views: number; likes: number };
  videos: Video[];
}

export interface CreatorProfile {
  type?: 'Individual' | 'Company' | 'Show';
  affiliation?: string;
  sourceName: string;
  aliases?: string[];
  name: string;
  handle?: string;
  displayHandle?: string;
  image?: string;
}
