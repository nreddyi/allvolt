/** These match backend/src/types.ts. */
export interface Connector {
  type: string; maxKw: number | null; total: number; free: number | null; outOfService: number | null; updatedAt: string | null;
}
export interface Station {
  source: string; id: string; name: string; address: string; mapsUrl: string | null;
  reportedPrice: string | null; lastChecked: string | null; temporarilyClosed: boolean;
  connectors: Connector[]; hasLiveStatus: boolean; kmFromStart: number | null; detourKm: number | null; credits: string[];
}
export interface SourceInfo { source: string; live: boolean; attribution: string; notice: string | null; fetchedAt: string }
export interface SearchResult extends SourceInfo { stations: Station[]; distanceKm?: number; driveMinutes?: number | null }

export interface Vehicle { id: string; name: string; rangeKm: number; connectors: string[] }
