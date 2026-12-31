/** These match backend/src/types.ts. */
export interface Connector {
  type: string; maxKw: number | null; total: number; free: number | null; outOfService: number | null; updatedAt: string | null;
}
export interface Position { lat: number; lng: number }
export interface Station {
  source: string; id: string; name: string; operator: string | null; address: string; mapsUrl: string | null; position: Position | null; kmAway: number | null;
  reportedPrice: string | null; lastChecked: string | null; temporarilyClosed: boolean;
  connectors: Connector[]; hasLiveStatus: boolean; kmFromStart: number | null; detourKm: number | null; credits: string[];
  rating: number | null; reviews: number | null; facilities: { open24: boolean | null; parking: boolean | null; restroom: boolean | null };
}
export interface SourceInfo { source: string; live: boolean; pretend: boolean; attribution: string; notice: string | null; fetchedAt: string }
export interface SearchResult extends SourceInfo { stations: Station[]; distanceKm?: number; driveMinutes?: number | null; ends?: [Position, Position] | null }

export interface ChargeConnector { id: string; label: string; type: string; kw: number; status: "free" | "busy" | "broken"; paisePerKwh: number; inUse?: { battery: number | null; minutesLeft: number | null } }
export interface ChargeStation { id: string; name: string; address: string; connectors: ChargeConnector[] }
export interface Network { id: string; name: string; test: boolean; pretend: boolean; available: boolean; stations: ChargeStation[] }
export interface NetworkInfo { id: string; name: string; test: boolean; pretend: boolean }
export interface Booking { id: string; network: string; networkName: string; stationId: string; stationName: string; connectorId: string; connectorLabel: string; connectorType: string; kw: number; paisePerKwh: number; start: string; keptUntil: string }
export interface Slot { start: string; free: boolean }
export interface Me { signedIn: boolean; phone: string | null; codeBy: "sms" | "terminal" | null }
export interface Ticket { id: string; message: string; reply: string | null; status: "open" | "closed"; createdAt: string; closedAt: string | null; station: string | null }
export interface Quote { holdPaise: number; maxWh: number; minutes: number; gstPercent: number; energyPaise: number; gstPaise: number; totalPaise: number }
export interface Session {
  id: string; state: "pending" | "checking" | "charging" | "stopping" | "billing" | "finished" | "failed"; test: boolean;
  network: string; networkName: string; stationId: string; stationName: string; connectorLabel: string; connectorType: string; kw: number;
  paisePerKwh: number; gstPercent: number; holdPaise: number; wh: number; watts: number; battery: number | null;
  energyPaise: number; gstPaise: number; totalPaise: number; billIsFinal: boolean; endReason: string | null; failure: string | null;
  createdAt: string; startedAt: string | null; readingAt: string | null; endedAt: string | null;
}

export interface Vehicle { id: string; name: string; rangeKm: number; connectors: string[]; batteryKwh: number | null; dcKw: number | null; acKw: number | null }
export interface Notice { id: string; title: string; text: string; at: string; session?: string }
