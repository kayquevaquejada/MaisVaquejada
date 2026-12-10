export type StoryMediaType = 'image' | 'video';

export interface StoryMediaItem {
  id: string;
  url: string;
  type: StoryMediaType;
  duration: number;
  created_at: string;
  expires_at?: string;
  views_count?: number;
  is_active?: boolean;
}

export interface ActiveStoryGroup {
  id: string;
  username: string;
  avatar: string;
  items: StoryMediaItem[];
  hasNew: boolean;
  isAd?: boolean;
  campaign?: any;
}

export interface CapturedStoryMedia {
  blob: Blob;
  previewUrl: string;
  type: StoryMediaType;
  width?: number;
  height?: number;
}
