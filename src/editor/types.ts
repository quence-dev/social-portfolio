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
  shared: Record<'creator' | 'shoot_date' | 'roles' | 'sponsors', string> | null;
  originalUpload: string | null;
  shootDate: string | null;
  thumbnail: string | null;
  roles: string[];
  sponsors: string[];
  posts: EditorPost[];
}

export interface Catalog {
  videos: EditorVideo[];
  uploads: Upload[];
  headers: string[];
}
