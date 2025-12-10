import config from '../../../.sdk_examples.config.json';
import { useState, useEffect, useCallback } from 'react';
import { WebComponent } from '@common/components';
import type { MpSdk } from '@common/public/assets/sdk';
import { buildRoomAnalysis, navigateToBestView, navigateToDoorView, calculateBestView, calculateDoorView } from './bestViewAlgorithm';
import type { RoomAnalysis, RoomInfo } from './types';
import './App.css';

function App() {
  const [mpSdk, setMpSdk] = useState<MpSdk>();
  const [roomAnalysis, setRoomAnalysis] = useState<RoomAnalysis | null>(null);
  const [expandedRooms, setExpandedRooms] = useState<Set<string>>(new Set());
  const [calculatingRoom, setCalculatingRoom] = useState<string | null>(null);

  // Initialize room analysis when SDK loads
  useEffect(() => {
    if (!mpSdk) return;

    mpSdk.App.state
      .waitUntil((state) => state.phase === mpSdk.App.Phase.PLAYING)
      .then(async () => {
        console.log('SDK ready, building room analysis...');
        const analysis = await buildRoomAnalysis(mpSdk);
        console.log(`Found ${analysis.rooms.size} rooms with ${analysis.sweepsById.size} sweeps`);
        setRoomAnalysis(analysis);
      });
  }, [mpSdk]);

  const handleBestViewClick = useCallback(
    async (roomId: string) => {
      if (!mpSdk || !roomAnalysis || calculatingRoom) return;

      setCalculatingRoom(roomId);
      try {
        await navigateToBestView(roomId, roomAnalysis, mpSdk);
        setRoomAnalysis({ ...roomAnalysis });
      } finally {
        setCalculatingRoom(null);
      }
    },
    [mpSdk, roomAnalysis, calculatingRoom]
  );

  const handleDoorViewClick = useCallback(
    async (roomId: string) => {
      if (!mpSdk || !roomAnalysis || calculatingRoom) return;

      setCalculatingRoom(roomId);
      try {
        await navigateToDoorView(roomId, roomAnalysis, mpSdk);
        setRoomAnalysis({ ...roomAnalysis });
      } finally {
        setCalculatingRoom(null);
      }
    },
    [mpSdk, roomAnalysis, calculatingRoom]
  );

  const handleSweepClick = useCallback(
    async (sweepId: string) => {
      if (!mpSdk) return;
      await mpSdk.Sweep.moveTo(sweepId, {
        transition: mpSdk.Sweep.Transition.FADEOUT,
        transitionTime: 1000,
      });
    },
    [mpSdk]
  );

  const handleAdjacentRoomClick = useCallback(
    (roomId: string) => {
      // Expand the clicked room and scroll to it
      setExpandedRooms((prev) => new Set(prev).add(roomId));
      // Navigate to that room's best view
      handleBestViewClick(roomId);
    },
    [handleBestViewClick]
  );

  const toggleRoomExpanded = useCallback((roomId: string) => {
    setExpandedRooms((prev) => {
      const next = new Set(prev);
      if (next.has(roomId)) {
        next.delete(roomId);
      } else {
        next.add(roomId);
      }
      return next;
    });
  }, []);

  const getRoomLabel = useCallback(
    (roomId: string): string => {
      return roomAnalysis?.rooms.get(roomId)?.label || roomId.slice(0, 8);
    },
    [roomAnalysis]
  );

  // Pre-calculate best views and door views for all rooms in background
  useEffect(() => {
    if (!mpSdk || !roomAnalysis) return;

    const calculateAllViews = async () => {
      for (const [roomId, roomInfo] of roomAnalysis.rooms) {
        // Calculate best view
        if (!roomInfo.bestViewSweepId && roomInfo.sweeps.length > 0) {
          const bestViewId = await calculateBestView(roomId, roomAnalysis, mpSdk);
          if (bestViewId) {
            roomInfo.bestViewSweepId = bestViewId;
          }
        }
        // Calculate door view
        if (!roomInfo.doorViewSweepId && roomInfo.exitSweeps.length > 0) {
          const doorView = calculateDoorView(roomId, roomAnalysis);
          if (doorView) {
            roomInfo.doorViewSweepId = doorView.doorSweepId;
          }
        }
      }
      // Trigger re-render
      setRoomAnalysis({ ...roomAnalysis });
    };

    calculateAllViews();
  }, [mpSdk, roomAnalysis?.isLoaded]);

  return (
    <div className="app-container">
      <div className="viewer-container">
        <WebComponent model={config.defaultSpace} getSdk={(sdk: MpSdk) => setMpSdk(sdk)} />
      </div>

      <div className="panel">
        <div className="panel-header">
          <h1>Best View Navigator</h1>
          <p>Click a room to navigate to its optimal viewpoint</p>
        </div>

        {!roomAnalysis ? (
          <div className="loading">
            <div className="loading-spinner" />
            Loading room data...
          </div>
        ) : (
          <>
            <div className="room-list">
              {Array.from(roomAnalysis.rooms.values())
                .sort((a, b) => b.estimatedFootprint - a.estimatedFootprint)
                .map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    isExpanded={expandedRooms.has(room.id)}
                    isCalculating={calculatingRoom === room.id}
                    onToggleExpand={() => toggleRoomExpanded(room.id)}
                    onBestViewClick={() => handleBestViewClick(room.id)}
                    onDoorViewClick={() => handleDoorViewClick(room.id)}
                    onSweepClick={handleSweepClick}
                    onAdjacentRoomClick={handleAdjacentRoomClick}
                    getRoomLabel={getRoomLabel}
                  />
                ))}
            </div>

            <div className="legend">
              <div className="legend-title">Legend</div>
              <div className="legend-items">
                <div className="legend-item">
                  <div className="legend-color door" />
                  <span>In ⌂</span>
                </div>
                <div className="legend-item">
                  <div className="legend-color best" />
                  <span>Out ★</span>
                </div>
                <div className="legend-item">
                  <div className="legend-color exit" />
                  <span>Exit</span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface RoomCardProps {
  room: RoomInfo;
  isExpanded: boolean;
  isCalculating: boolean;
  onToggleExpand: () => void;
  onBestViewClick: () => void;
  onDoorViewClick: () => void;
  onSweepClick: (sweepId: string) => void;
  onAdjacentRoomClick: (roomId: string) => void;
  getRoomLabel: (roomId: string) => string;
}

function RoomCard({
  room,
  isExpanded,
  isCalculating,
  onToggleExpand,
  onBestViewClick,
  onDoorViewClick,
  onSweepClick,
  onAdjacentRoomClick,
  getRoomLabel,
}: RoomCardProps) {
  const exitSweepIds = new Set(room.exitSweeps.map((e) => e.sweepId));
  const hasDoorView = room.exitSweeps.length > 0;

  return (
    <div className={`room-card ${isCalculating ? 'calculating' : ''}`}>
      <div className="room-header">
        <div className="room-title" onClick={onToggleExpand}>
          <span className="room-label">{room.label}</span>
          <span className="room-sweep-count">{room.sweeps.length} sweeps</span>
        </div>
        <div className="room-buttons">
          {hasDoorView && (
            <button
              className="view-button door"
              onClick={onDoorViewClick}
              disabled={isCalculating}
              title="View from doorway looking into room"
            >
              In
            </button>
          )}
          <button
            className="view-button best"
            onClick={onBestViewClick}
            disabled={isCalculating}
            title="View from interior looking toward exits"
          >
            {isCalculating ? '...' : 'Out'}
          </button>
        </div>
        <button
          className={`expand-toggle ${isExpanded ? 'expanded' : ''}`}
          onClick={onToggleExpand}
        >
          ▼
        </button>
      </div>

      {isExpanded && (
        <div className="room-details">
          <div className="detail-section">
            <div className="detail-label">Room ID (from sweep.roomInfo)</div>
            <span className="room-id-value">{room.id}</span>
          </div>

          <div className="detail-section">
            <div className="detail-label">Legacy Room.data Match</div>
            {room.legacyRoomData ? (
              <div className="legacy-room-info">
                <span className="legacy-match">Found</span>
                <div className="legacy-details">
                  <div>Label: {room.legacyRoomData.label}</div>
                  <div className="bounds-info">
                    Bounds: ({room.legacyRoomData.bounds.min.x.toFixed(2)}, {room.legacyRoomData.bounds.min.y.toFixed(2)}, {room.legacyRoomData.bounds.min.z.toFixed(2)}) → ({room.legacyRoomData.bounds.max.x.toFixed(2)}, {room.legacyRoomData.bounds.max.y.toFixed(2)}, {room.legacyRoomData.bounds.max.z.toFixed(2)})
                  </div>
                </div>
              </div>
            ) : (
              <span className="legacy-no-match">No match in Room.data</span>
            )}
          </div>

          <div className="detail-section">
            <div className="detail-label">Stats</div>
            <div className="room-stats">
              <span className="stat">{room.sweeps.length} sweeps</span>
              <span className="stat">{room.adjacentRoomIds.length} exits</span>
              <span className="stat">~{room.estimatedFootprint.toFixed(1)} m² footprint</span>
            </div>
          </div>

          <div className="detail-section">
            <div className="detail-label">Adjacent Rooms</div>
            {room.adjacentRoomIds.length > 0 ? (
              <div className="adjacent-rooms">
                {room.adjacentRoomIds.map((adjRoomId) => (
                  <span
                    key={adjRoomId}
                    className="adjacent-room-tag"
                    onClick={() => onAdjacentRoomClick(adjRoomId)}
                    title={`Navigate to ${getRoomLabel(adjRoomId)}`}
                  >
                    {getRoomLabel(adjRoomId)}
                  </span>
                ))}
              </div>
            ) : (
              <span className="no-adjacent">No adjacent rooms</span>
            )}
          </div>

          <div className="detail-section">
            <div className="detail-label">Sweeps</div>
            <div className="sweep-list">
              {room.sweeps.map((sweep) => {
                const isBestView = sweep.id === room.bestViewSweepId;
                const isDoorView = sweep.id === room.doorViewSweepId;
                const isExit = exitSweepIds.has(sweep.id);
                return (
                  <span
                    key={sweep.id}
                    className={`sweep-tag ${isBestView ? 'best-view' : ''} ${isDoorView && !isBestView ? 'door-view' : ''} ${isExit && !isBestView && !isDoorView ? 'exit' : ''}`}
                    onClick={() => onSweepClick(sweep.id)}
                    title={`${isBestView ? 'Best View' : ''}${isDoorView ? 'Door View' : ''}${isExit ? ' (Exit)' : ''} - Click to navigate`}
                  >
                    {sweep.id.slice(0, 8)}
                    {isBestView && ' ★'}
                    {isDoorView && !isBestView && ' ⌂'}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
