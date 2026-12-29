import type { VideoMetadata, VideoSource } from '../../../content/mediaTypes';
export type { MediaSource, VideoMetadata, VideoSource } from '../../../content/mediaTypes';

export type VideoPlayState =
  "idle" | "resolving" | "ready" | "playing" | "completed" | "error";

export interface VideoPlayerProps {
  /** Initial position only; never reapplied after manual seeking or pause/resume. */
  startAtSeconds?: number;
  compact?: boolean;
  isLandscapeCompact?: boolean;
  metadata?: VideoMetadata;
  onEnd?: () => void;
  onError?: (error: unknown) => void;
  onLoad?: () => void;
  onPlay?: () => void;
  source: VideoSource | null | undefined;
  testID?: string;
  title?: string;
}
