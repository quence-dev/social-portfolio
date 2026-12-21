import type { CreatorProfile } from '../types';

export interface Upload {
  postId: string;
  url: string;
  videoId: string;
}

export interface EditorPost {
  postId: string;
  url: string;
  platform: string;
  caption: string;
  postingCreators: string[];
}

export interface EditorVideo {
  videoId: string;
  creator: string;
  shared: Record<'creator' | 'shoot_date' | 'roles' | 'sponsors', string> & { appearances?: string; shoot_id?: string } | null;
  originalUpload: string | null;
  shootDate: string | null;
  thumbnail: string | null;
  roles: string[];
  sponsors: string[];
  posts: EditorPost[];
}

export interface Shoot {
  id: string;
  date: string;
  who: string;
  whoType?: CreatorProfile['type'];
  where: string;
  expected: number | null;
  ids: string[];
  note: string;
  actors: string;
  sponsors: string;
}

export interface Person extends Pick<CreatorProfile, 'type' | 'affiliation'> {
  profileId?: string;
  values?: Record<string, string>;
  name: string;
  handles: string[];
}

export interface Catalog {
  people: Person[];
  destination?: string;
  offline?: boolean;
  pending?: { id: string; label: string; error?: string; details: Record<string, string> }[];
  editRows?: EditablePost[];
  shoots: Shoot[];
  videos: EditorVideo[];
  uploads: Upload[];
  headers: string[];
}

export interface EditablePost extends Upload {
  index: number;
  creator: string;
  values: Record<'include' | 'roles' | 'sponsors' | 'shoot_date' | 'publish_date' |
    'appearances' | 'posting_creators' | 'likes' | 'views', string>;
}
