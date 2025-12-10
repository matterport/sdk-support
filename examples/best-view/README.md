# Best View - Room Navigation Example

This example demonstrates how to programmatically find the "best view" within each room of a Matterport Space and navigate users to optimal viewpoints.

## The Problem

Matterport Spaces are organized into rooms, but the SDK doesn't provide a direct method to:
1. Navigate to a specific room
2. Determine the "best" viewing position within a room
3. Calculate which direction to face when entering a room

This example solves these problems using the available SDK primitives.

## Key Concepts

### Sweeps and Rooms

- **Sweep**: A position where a user can stand in the 3D space. Each sweep has a unique ID, position, and list of neighboring sweeps.
- **Room**: A bounded area containing one or more sweeps. Rooms are defined by box bounds (legacy rooms).
- **roomInfo.id**: Each `ObservableSweepData` has a `roomInfo.id` property that identifies which room the sweep belongs to.

### The Algorithm

#### Step 1: Index Sweeps by Room

We subscribe to `mpSdk.Sweep.data` and group sweeps by their `roomInfo.id`:

```typescript
const sweepsByRoom: Map<string, Sweep.ObservableSweepData[]> = new Map();

mpSdk.Sweep.data.subscribe({
  onAdded(index, sweep) {
    const roomId = sweep.roomInfo?.id;
    if (roomId) {
      const roomSweeps = sweepsByRoom.get(roomId) || [];
      roomSweeps.push(sweep);
      sweepsByRoom.set(roomId, roomSweeps);
    }
  }
});
```

#### Step 2: Build Room Adjacency Graph

To understand room relationships, we analyze sweep neighbors:

```typescript
// For each sweep, check if any neighbors are in different rooms
function buildRoomAdjacency(sweepsByRoom, allSweeps) {
  const adjacency: Map<string, Set<string>> = new Map();

  for (const [roomId, sweeps] of sweepsByRoom) {
    const adjacentRooms = new Set<string>();

    for (const sweep of sweeps) {
      for (const neighborId of sweep.neighbors) {
        const neighbor = allSweeps.get(neighborId);
        if (neighbor?.roomInfo?.id && neighbor.roomInfo.id !== roomId) {
          adjacentRooms.add(neighbor.roomInfo.id);
        }
      }
    }

    adjacency.set(roomId, adjacentRooms);
  }

  return adjacency;
}
```

#### Step 3: Find "Exit" Sweeps

An "exit sweep" is a sweep that has at least one neighbor in a different room:

```typescript
function findExitSweeps(roomId: string, sweepsByRoom, allSweeps) {
  const sweeps = sweepsByRoom.get(roomId) || [];
  const exits: Array<{ sweep: Sweep, neighborInOtherRoom: Sweep }> = [];

  for (const sweep of sweeps) {
    for (const neighborId of sweep.neighbors) {
      const neighbor = allSweeps.get(neighborId);
      if (neighbor?.roomInfo?.id && neighbor.roomInfo.id !== roomId) {
        exits.push({ sweep, neighborInOtherRoom: neighbor });
      }
    }
  }

  return exits;
}
```

#### Step 4: Calculate Best View (Furthest from All Exits)

The "best view" is defined as the sweep that maximizes the total distance to all exit points. This gives us the most "interior" position in the room:

```typescript
async function findBestView(roomId: string, mpSdk) {
  const sweepGraph = await mpSdk.Sweep.createGraph();
  const roomSweeps = sweepsByRoom.get(roomId);
  const exitSweeps = findExitSweeps(roomId, sweepsByRoom, allSweeps);

  let bestSweep = null;
  let maxTotalDistance = -1;

  for (const sweep of roomSweeps) {
    let totalDistance = 0;
    const sweepVertex = sweepGraph.vertex(sweep.sid);

    for (const exit of exitSweeps) {
      const exitVertex = sweepGraph.vertex(exit.sweep.sid);
      const result = mpSdk.Graph.createAStarRunner(
        sweepGraph,
        sweepVertex,
        exitVertex
      ).exec();

      if (result.status === mpSdk.Graph.AStarStatus.SUCCESS) {
        totalDistance += result.cost;
      }
    }

    if (totalDistance > maxTotalDistance) {
      maxTotalDistance = totalDistance;
      bestSweep = sweep;
    }
  }

  return bestSweep;
}
```

#### Step 5: Navigate with Camera Facing Exits

When navigating to the best view, we calculate the rotation to face toward the exits. If there are multiple exits, we calculate the centroid (average position) of all exit positions and face that direction, giving a balanced view of all entry points:

```typescript
function calculateRotationTowardExits(
  sweepPosition: Vector3,
  exitSweeps: ExitSweep[]
): { x: number; y: number } {
  if (exitSweeps.length === 0) {
    return { x: 0, y: 0 };
  }

  // Calculate centroid of all exit neighbor positions
  let centroidX = 0;
  let centroidZ = 0;

  for (const exit of exitSweeps) {
    centroidX += exit.neighborPosition.x;
    centroidZ += exit.neighborPosition.z;
  }

  centroidX /= exitSweeps.length;
  centroidZ /= exitSweeps.length;

  // Calculate direction from sweep to centroid
  const dx = centroidX - sweepPosition.x;
  const dz = centroidZ - sweepPosition.z;

  // Convert to rotation (y-axis rotation in degrees)
  const rotationY = Math.atan2(dx, -dz) * (180 / Math.PI);

  return { x: 0, y: rotationY };
}

async function navigateToBestView(roomId: string, mpSdk) {
  const bestSweep = await findBestView(roomId, mpSdk);
  const exitSweeps = findExitSweeps(roomId, sweepsByRoom, allSweeps);

  const rotation = calculateRotationTowardExits(bestSweep.position, exitSweeps);

  await mpSdk.Sweep.moveTo(bestSweep.sid, {
    rotation,
    transition: mpSdk.Sweep.Transition.FADEOUT,
  });
}
```

## UI Features

The example provides a React-based UI that displays:

1. **Room List**: All rooms in the space with their labels
2. **Adjacent Rooms**: For each room, shows which other rooms are connected
3. **Sweep List**: All sweeps belonging to each room
4. **Best View Indicator**: Highlights the sweep calculated as the "best view"
5. **Click to Navigate**: Click any room to navigate to its best view

## Data Structures

### RoomInfo
```typescript
interface RoomInfo {
  id: string;
  label: string;
  sweeps: Sweep.ObservableSweepData[];
  adjacentRoomIds: Set<string>;
  bestViewSweepId: string | null;
  exitSweeps: ExitSweep[];
}
```

### ExitSweep
```typescript
interface ExitSweep {
  sweepId: string;
  neighborSweepId: string;
  neighborRoomId: string;
}
```

## Limitations

- **Legacy Rooms Only**: The SDK only exposes legacy rooms (box bounds), which are not perfectly accurate representations of room boundaries.
- **Unaligned Sweeps**: Some sweeps may not have a `roomInfo.id` if they are unaligned. These are excluded from the analysis.

## Running the Example

1. Ensure you have a valid `.sdk_examples.config.json` in the repository root with your SDK key and default space ID
2. Run `yarn install` from the repository root
3. Run `yarn workspace best-view dev`
4. Open the displayed URL in your browser

## Files

- `src/App.tsx` - Main React component with UI
- `src/App.css` - Styling for the UI panel
- `src/bestViewAlgorithm.ts` - Core algorithm implementation
- `src/types.ts` - TypeScript interfaces
- `src/main.tsx` - React entry point
