
export type PhotoKind = "start" | "end" | "banner" | "moment";

export interface PhotoAsset {
  id: string;
  kind: PhotoKind;
  uri: string;
  width: number;
  height: number;
  createdAt: number;
}
