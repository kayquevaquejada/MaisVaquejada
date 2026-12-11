export interface FavoriteRecord {
  id: string;
  user_id: string;
  vaquejada_id: string;
  created_at: string;
}

export interface ProximityBadgeInfo {
  label: string;
  isPast: boolean;
  daysUntil: number | null;
}
