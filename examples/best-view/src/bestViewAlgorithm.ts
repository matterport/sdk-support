import type { MpSdk } from '@common/public/assets/sdk';
import type { RoomInfo, SweepInfo, ExitSweep, RoomAnalysis, LegacyRoomData } from './types';

export type { RoomInfo, SweepInfo, ExitSweep, RoomAnalysis, LegacyRoomData };

/**
 * Estimates the footprint of a room based on the bounding box of its sweeps.
 * This provides a rough relative size metric for sorting rooms by importance.
 */
export function estimateRoomFootprint(sweeps: SweepInfo[]): number {
  if (sweeps.length === 0) return 0;
  if (sweeps.length === 1) return 1; // Single sweep rooms get minimal footprint

  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (const sweep of sweeps) {
    minX = Math.min(minX, sweep.position.x);
    maxX = Math.max(maxX, sweep.position.x);
    minZ = Math.min(minZ, sweep.position.z);
    maxZ = Math.max(maxZ, sweep.position.z);
  }

  const width = maxX - minX;
  const depth = maxZ - minZ;

  // Return area (width * depth) as the footprint estimate
  return width * depth;
}

/**
 * Builds an index of all sweeps grouped by their room ID.
 * Also creates a lookup map of all sweeps by their ID.
 */
export async function buildRoomAnalysis(mpSdk: MpSdk): Promise<RoomAnalysis> {
  // Wait for sweep and room data to be available
  const [sweepsCollection, legacyRoomsCollection] = await Promise.all([
    mpSdk.Sweep.data.waitUntil(() => true),
    mpSdk.Room.data.waitUntil(() => true),
  ]);

  // Build legacy rooms lookup
  const legacyRooms = new Map<string, LegacyRoomData>();
  for (const roomId in legacyRoomsCollection) {
    const room = legacyRoomsCollection[roomId];
    legacyRooms.set(room.id, {
      id: room.id,
      label: room.label,
      bounds: {
        min: { ...room.bounds.min },
        max: { ...room.bounds.max },
      },
    });
  }

  console.log(`Found ${legacyRooms.size} legacy rooms from Room.data`);

  const rooms = new Map<string, RoomInfo>();
  const sweepsById = new Map<string, SweepInfo & { roomId: string | undefined }>();

  // Log first sweep's roomInfo to see what properties are available
  const firstSweepId = Object.keys(sweepsCollection)[0];
  if (firstSweepId) {
    console.log('Sample roomInfo:', sweepsCollection[firstSweepId].roomInfo);
  }

  // Index all sweeps and group by room
  // Room IDs and labels come from sweep.roomInfo (RoomBounds data)
  for (const sweepId in sweepsCollection) {
    const sweep = sweepsCollection[sweepId];
    const roomInfo = sweep.roomInfo as { id?: string; label?: string };
    const roomId = roomInfo?.id;

    const sweepInfo: SweepInfo & { roomId: string | undefined } = {
      id: sweep.sid,
      position: { ...sweep.position },
      neighborIds: [...sweep.neighbors],
      roomId,
    };

    sweepsById.set(sweep.sid, sweepInfo);

    // Group sweeps by room - create room entry if needed
    if (roomId) {
      if (!rooms.has(roomId)) {
        // Check if there's a matching legacy room
        const legacyMatch = legacyRooms.get(roomId) || null;

        // Use legacy label if available, otherwise use roomInfo label
        const label = legacyMatch?.label || roomInfo.label || `Room ${roomId.slice(0, 6)}`;

        rooms.set(roomId, {
          id: roomId,
          label,
          sweeps: [],
          adjacentRoomIds: [],
          exitSweeps: [],
          bestViewSweepId: null,
          doorViewSweepId: null,
          estimatedFootprint: 0,
          legacyRoomData: legacyMatch,
          isCalculating: false,
        });
      }
      rooms.get(roomId)!.sweeps.push(sweepInfo);
    }
  }

  // Build adjacency information and exit sweeps
  for (const [roomId, roomInfo] of rooms) {
    const adjacentRoomIds = new Set<string>();
    const exitSweeps: ExitSweep[] = [];

    for (const sweep of roomInfo.sweeps) {
      for (const neighborId of sweep.neighborIds) {
        const neighbor = sweepsById.get(neighborId);
        if (neighbor && neighbor.roomId && neighbor.roomId !== roomId) {
          adjacentRoomIds.add(neighbor.roomId);

          // Check if this exit already exists (avoid duplicates)
          const existingExit = exitSweeps.find(
            (e) => e.sweepId === sweep.id && e.neighborSweepId === neighborId
          );
          if (!existingExit) {
            exitSweeps.push({
              sweepId: sweep.id,
              neighborSweepId: neighborId,
              neighborRoomId: neighbor.roomId,
              neighborPosition: neighbor.position,
            });
          }
        }
      }
    }

    roomInfo.adjacentRoomIds = Array.from(adjacentRoomIds);
    roomInfo.exitSweeps = exitSweeps;
    roomInfo.estimatedFootprint = estimateRoomFootprint(roomInfo.sweeps);
  }

  return { rooms, sweepsById, isLoaded: true };
}

/**
 * Finds the "best view" sweep in a room.
 * The best view is the sweep that maximizes total distance to all exit points.
 * This gives us the most "interior" position with the best overview of the room.
 */
export async function calculateBestView(
  roomId: string,
  roomAnalysis: RoomAnalysis,
  mpSdk: MpSdk
): Promise<string | null> {
  const roomInfo = roomAnalysis.rooms.get(roomId);
  if (!roomInfo || roomInfo.sweeps.length === 0) {
    return null;
  }

  // If there are no exits, just pick the first sweep
  if (roomInfo.exitSweeps.length === 0) {
    return roomInfo.sweeps[0].id;
  }

  // If there's only one sweep, that's our best view
  if (roomInfo.sweeps.length === 1) {
    return roomInfo.sweeps[0].id;
  }

  const sweepGraph = await mpSdk.Sweep.createGraph();

  let bestSweepId: string | null = null;
  let maxTotalDistance = -1;

  // Get unique exit sweep IDs within this room
  const exitSweepIds = new Set(roomInfo.exitSweeps.map((e) => e.sweepId));

  for (const sweep of roomInfo.sweeps) {
    const sweepVertex = sweepGraph.vertex(sweep.id);
    if (!sweepVertex) continue;

    let totalDistance = 0;
    let pathsFound = 0;

    // Calculate total distance to all exit sweeps
    for (const exitSweepId of exitSweepIds) {
      const exitVertex = sweepGraph.vertex(exitSweepId);
      if (!exitVertex) continue;

      // Don't calculate path from exit to itself
      if (sweep.id === exitSweepId) {
        continue;
      }

      const runner = mpSdk.Graph.createAStarRunner(sweepGraph, sweepVertex, exitVertex);
      const result = runner.exec();
      runner.dispose();

      if (result.status === mpSdk.Graph.AStarStatus.SUCCESS) {
        totalDistance += result.cost;
        pathsFound++;
      }
    }

    // Prefer sweeps that have paths to more exits, then by total distance
    const score = pathsFound > 0 ? totalDistance : 0;

    if (score > maxTotalDistance) {
      maxTotalDistance = score;
      bestSweepId = sweep.id;
    }
  }

  // Cleanup
  sweepGraph.dispose();

  return bestSweepId;
}

/**
 * Finds the best "door view" sweep - an exit sweep that provides the widest view into the room.
 * This is the exit sweep leading to the room with the most sweeps (main entrance),
 * and we'll face toward the sweep furthest from it.
 */
export function calculateDoorView(
  roomId: string,
  roomAnalysis: RoomAnalysis
): { doorSweepId: string; targetSweepId: string } | null {
  const roomInfo = roomAnalysis.rooms.get(roomId);
  if (!roomInfo || roomInfo.exitSweeps.length === 0) {
    return null;
  }

  // Find the best exit sweep - the one leading to the room with the most sweeps
  let bestExitSweep: ExitSweep | null = null;
  let maxAdjacentSweeps = -1;

  for (const exit of roomInfo.exitSweeps) {
    const adjacentRoom = roomAnalysis.rooms.get(exit.neighborRoomId);
    const sweepCount = adjacentRoom ? adjacentRoom.sweeps.length : 0;

    if (sweepCount > maxAdjacentSweeps) {
      maxAdjacentSweeps = sweepCount;
      bestExitSweep = exit;
    }
  }

  if (!bestExitSweep) {
    return null;
  }

  // Find the sweep furthest from the door sweep (to look at)
  const doorSweep = roomInfo.sweeps.find((s) => s.id === bestExitSweep!.sweepId);
  if (!doorSweep) {
    return null;
  }

  let furthestSweep: SweepInfo | null = null;
  let maxDistance = -1;

  for (const sweep of roomInfo.sweeps) {
    if (sweep.id === doorSweep.id) continue;

    const dx = sweep.position.x - doorSweep.position.x;
    const dz = sweep.position.z - doorSweep.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance > maxDistance) {
      maxDistance = distance;
      furthestSweep = sweep;
    }
  }

  // If no other sweeps, use the best view sweep or fall back to door sweep
  const targetSweepId = furthestSweep?.id || roomInfo.bestViewSweepId || doorSweep.id;

  return {
    doorSweepId: bestExitSweep.sweepId,
    targetSweepId,
  };
}

/**
 * Calculates the optimal "Out" view target using room bounds.
 * Finds the corner of the room bounds furthest from the viewing position,
 * giving the widest possible view toward exits.
 */
export function calculateBoundsBasedOutTarget(
  _viewPosition: { x: number; z: number },
  bounds: { min: { x: number; z: number }; max: { x: number; z: number } },
  exitSweeps: ExitSweep[]
): { x: number; z: number } {
  // If we have exits, calculate weighted centroid of exits
  if (exitSweeps.length > 0) {
    let centroidX = 0;
    let centroidZ = 0;
    for (const exit of exitSweeps) {
      centroidX += exit.neighborPosition.x;
      centroidZ += exit.neighborPosition.z;
    }
    return {
      x: centroidX / exitSweeps.length,
      z: centroidZ / exitSweeps.length,
    };
  }

  // Fallback: look toward center of bounds
  return {
    x: (bounds.min.x + bounds.max.x) / 2,
    z: (bounds.min.z + bounds.max.z) / 2,
  };
}

/**
 * Calculates the optimal "In" view target using room bounds.
 * From the door position, finds the point that gives the widest view of the room.
 * This is typically the corner furthest from the door, or the center if that provides better coverage.
 */
export function calculateBoundsBasedInTarget(
  doorPosition: { x: number; z: number },
  bounds: { min: { x: number; z: number }; max: { x: number; z: number } }
): { x: number; z: number } {
  // Get all corners of the room bounds
  const corners = [
    { x: bounds.min.x, z: bounds.min.z },
    { x: bounds.min.x, z: bounds.max.z },
    { x: bounds.max.x, z: bounds.min.z },
    { x: bounds.max.x, z: bounds.max.z },
  ];

  // Find the corner furthest from the door
  let furthestCorner = corners[0];
  let maxDistance = -1;

  for (const corner of corners) {
    const dx = corner.x - doorPosition.x;
    const dz = corner.z - doorPosition.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance > maxDistance) {
      maxDistance = distance;
      furthestCorner = corner;
    }
  }

  // Calculate a point between center and furthest corner for optimal viewing
  const center = {
    x: (bounds.min.x + bounds.max.x) / 2,
    z: (bounds.min.z + bounds.max.z) / 2,
  };

  // Blend 70% toward furthest corner, 30% toward center for a balanced view
  return {
    x: center.x * 0.3 + furthestCorner.x * 0.7,
    z: center.z * 0.3 + furthestCorner.z * 0.7,
  };
}

/**
 * Calculates the camera rotation to face a specific target position.
 */
export function calculateRotationToward(
  fromPosition: { x: number; z: number },
  toPosition: { x: number; z: number }
): { x: number; y: number } {
  const dx = toPosition.x - fromPosition.x;
  const dz = toPosition.z - fromPosition.z;

  const rotationY = Math.atan2(dx, dz) * (180 / Math.PI) + 180;

  return { x: 0, y: rotationY };
}

/**
 * Calculates the camera rotation to face toward exits.
 * If there are multiple exits, calculates a weighted centroid where exits
 * leading to rooms with more sweeps (like hallways) have higher weight.
 */
export function calculateRotationTowardExits(
  sweepPosition: { x: number; y: number; z: number },
  exitSweeps: ExitSweep[],
  rooms: Map<string, RoomInfo>
): { x: number; y: number } {
  if (exitSweeps.length === 0) {
    return { x: 0, y: 0 }; // Default rotation
  }

  // Calculate weighted centroid - weight by sweep count of adjacent room
  let weightedX = 0;
  let weightedZ = 0;
  let totalWeight = 0;

  for (const exit of exitSweeps) {
    const adjacentRoom = rooms.get(exit.neighborRoomId);
    // Weight by sweep count (minimum 1 to avoid zero weight)
    const weight = adjacentRoom ? adjacentRoom.sweeps.length : 1;

    weightedX += exit.neighborPosition.x * weight;
    weightedZ += exit.neighborPosition.z * weight;
    totalWeight += weight;
  }

  if (totalWeight === 0) {
    return { x: 0, y: 0 };
  }

  const centroidX = weightedX / totalWeight;
  const centroidZ = weightedZ / totalWeight;

  // Calculate direction from sweep to centroid
  const dx = centroidX - sweepPosition.x;
  const dz = centroidZ - sweepPosition.z;

  // Convert to rotation (y-axis rotation in degrees)
  // Add 180 to face toward exits (SDK rotation is inverted)
  const rotationY = Math.atan2(dx, dz) * (180 / Math.PI) + 180;

  return { x: 0, y: rotationY };
}

/**
 * Navigates to the best view in a room with camera facing toward exits.
 */
export async function navigateToBestView(
  roomId: string,
  roomAnalysis: RoomAnalysis,
  mpSdk: MpSdk,
  onCalculating?: (isCalculating: boolean) => void
): Promise<void> {
  const roomInfo = roomAnalysis.rooms.get(roomId);
  if (!roomInfo) return;

  onCalculating?.(true);

  try {
    // Calculate best view if not already cached
    let bestSweepId = roomInfo.bestViewSweepId;
    if (!bestSweepId) {
      bestSweepId = await calculateBestView(roomId, roomAnalysis, mpSdk);
      if (bestSweepId) {
        roomInfo.bestViewSweepId = bestSweepId;
      }
    }

    if (!bestSweepId) {
      console.warn(`No best view found for room ${roomId}`);
      return;
    }

    // Get sweep position for rotation calculation
    const sweep = roomInfo.sweeps.find((s) => s.id === bestSweepId);
    if (!sweep) return;

    let rotation: { x: number; y: number };

    // Use room bounds if available for optimal viewing angle
    if (roomInfo.legacyRoomData?.bounds) {
      const target = calculateBoundsBasedOutTarget(
        sweep.position,
        roomInfo.legacyRoomData.bounds,
        roomInfo.exitSweeps
      );
      rotation = calculateRotationToward(sweep.position, target);
    } else {
      // Fallback: weighted centroid of exits
      rotation = calculateRotationTowardExits(sweep.position, roomInfo.exitSweeps, roomAnalysis.rooms);
    }

    // Navigate to the best view
    await mpSdk.Sweep.moveTo(bestSweepId, {
      rotation,
      transition: mpSdk.Sweep.Transition.FADEOUT,
      transitionTime: 1500,
    });
  } finally {
    onCalculating?.(false);
  }
}

/**
 * Navigates to the door view - standing at the main entrance looking into the room.
 */
export async function navigateToDoorView(
  roomId: string,
  roomAnalysis: RoomAnalysis,
  mpSdk: MpSdk,
  onCalculating?: (isCalculating: boolean) => void
): Promise<void> {
  const roomInfo = roomAnalysis.rooms.get(roomId);
  if (!roomInfo) return;

  onCalculating?.(true);

  try {
    const doorView = calculateDoorView(roomId, roomAnalysis);
    if (!doorView) {
      console.warn(`No door view found for room ${roomId}`);
      return;
    }

    // Cache the door view sweep
    roomInfo.doorViewSweepId = doorView.doorSweepId;

    // Get door sweep position
    const doorSweep = roomInfo.sweeps.find((s) => s.id === doorView.doorSweepId);
    if (!doorSweep) return;

    let rotation: { x: number; y: number };

    // Use room bounds if available for optimal viewing angle into room
    if (roomInfo.legacyRoomData?.bounds) {
      const target = calculateBoundsBasedInTarget(
        doorSweep.position,
        roomInfo.legacyRoomData.bounds
      );
      rotation = calculateRotationToward(doorSweep.position, target);
    } else {
      // Fallback: look at furthest sweep
      const targetSweep = roomInfo.sweeps.find((s) => s.id === doorView.targetSweepId);
      if (!targetSweep) return;
      rotation = calculateRotationToward(doorSweep.position, targetSweep.position);
    }

    // Navigate to the door sweep
    await mpSdk.Sweep.moveTo(doorView.doorSweepId, {
      rotation,
      transition: mpSdk.Sweep.Transition.FADEOUT,
      transitionTime: 1500,
    });
  } finally {
    onCalculating?.(false);
  }
}
