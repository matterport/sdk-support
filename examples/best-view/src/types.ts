import type { MpSdk } from '@common/public/assets/sdk';

export type Sweep = MpSdk['Sweep'];
export type Room = MpSdk['Room'];
export type Graph = MpSdk['Graph'];

export interface ExitSweep {
  /** The sweep ID within the current room that leads to an exit */
  sweepId: string;
  /** The sweep ID in the adjacent room */
  neighborSweepId: string;
  /** The room ID of the adjacent room */
  neighborRoomId: string;
  /** Position of the neighbor sweep (for camera direction calculation) */
  neighborPosition: { x: number; y: number; z: number };
}

export interface LegacyRoomData {
  id: string;
  label: string;
  bounds: {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
  };
}

export interface RoomInfo {
  /** Room ID */
  id: string;
  /** Room label/name */
  label: string;
  /** All sweeps in this room */
  sweeps: SweepInfo[];
  /** IDs of adjacent rooms (rooms reachable via sweep neighbors) */
  adjacentRoomIds: string[];
  /** Sweeps that have neighbors in other rooms */
  exitSweeps: ExitSweep[];
  /** The sweep ID calculated as the "best view" (interior, facing exits) */
  bestViewSweepId: string | null;
  /** The sweep ID for "door view" (at exit, facing into room) */
  doorViewSweepId: string | null;
  /** Estimated footprint based on sweep bounding box (for sorting by room size) */
  estimatedFootprint: number;
  /** Matching legacy Room.data entry if found */
  legacyRoomData: LegacyRoomData | null;
  /** Whether best view calculation is in progress */
  isCalculating: boolean;
}

export interface SweepInfo {
  id: string;
  position: { x: number; y: number; z: number };
  neighborIds: string[];
}

export interface RoomAnalysis {
  rooms: Map<string, RoomInfo>;
  sweepsById: Map<string, SweepInfo & { roomId: string | undefined }>;
  isLoaded: boolean;
}
