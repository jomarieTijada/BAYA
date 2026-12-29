/**
 * Production-Ready Media Source Abstraction for BAYA.
 * Standardizes local assets and remote CDN endpoints.
 */

/** Serialized content uses asset IDs, never file paths or executable imports. */
export type MediaSource =
  | { type: "asset"; assetId: string }
  | { type: "local"; source: number }
  | { type: "remote"; source: string }
  | null;
export type VideoSource = MediaSource;

export interface VideoMetadata {
  cdnPath?: string;
  durationSeconds?: number;
  mimeType?: string;
  originalFilename?: string;
}
