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

export interface Shoot {
  id: string;
  date: string;
  who: string;
  where: string;
  expected: number | null;
  ids: string[];
  note: string;
  actors: string;
  sponsors: string;
}

export interface Person {
  name: string;
  handles: string[];
}

export interface Catalog {
  people: Person[];
  destination?: string;
  shoots: Shoot[];
  videos: EditorVideo[];
  uploads: Upload[];
  headers: string[];
}
