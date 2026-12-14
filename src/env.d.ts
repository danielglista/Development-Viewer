/// <reference types="vite/client" />
declare const CESIUM_BASE_URL: string;
interface ImportMetaEnv {
  readonly VITE_BASEMAP?: string;
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
}
