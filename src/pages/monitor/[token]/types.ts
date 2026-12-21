export interface MonitorPhoto {
  id: string;
  url: string;
  caption: string | null;
  uploaded_by: string | null;
  uploaded_at: string | null;
  status: string;
  on_wall: boolean;
  flagged: boolean;
  safety_label: string | null;
  safety_score: number | null;
  media_type?: string | null;
  mime_type?: string | null;
}

/** The wedding may arrive as a plain name or a small object. */
export type MonitorWedding = string | { title?: string | null; name?: string | null } | null;

export interface MonitorStatusPayload {
  wedding?: MonitorWedding;
  monitor_name?: string | null;
  auto_post_clean_photos?: boolean;
  waiting?: number;
  poll_seconds?: number;
}

export interface MonitorQueuePayload {
  waiting?: MonitorPhoto[];
  recently_posted?: MonitorPhoto[];
}