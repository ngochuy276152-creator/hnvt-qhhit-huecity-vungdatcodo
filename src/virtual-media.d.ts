declare module 'virtual:hue-media' {
  export interface HueMediaItem {
    file: string;
    name: string;
    url: string;
    size: number;
  }
  export const videos: HueMediaItem[];
  export const audios: HueMediaItem[];
}
