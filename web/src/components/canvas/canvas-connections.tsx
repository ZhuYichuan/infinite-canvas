import { memo, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { X } from "lucide-react";

import { canvasThemes } from "@/lib/canvas-theme";
import { useThemeStore } from "@/stores/use-theme-store";
import type { CanvasConnection, CanvasNodeData, ConnectionHandle, ViewportTransform } from "@/types/canvas";
import {
    CANVAS_HANDLE_OFFSET,
    getConnectionBezierCurve,
    getCubicBezierPoint,
    type CubicBezierCurve,
} from "@/lib/canvas/canvas-node-geometry";

export interface ConnectionPathProps {
    connection: CanvasConnection;
    from: CanvasNodeData;
    to: CanvasNodeData;
    viewport?: ViewportTransform;
    active: boolean;
    isSelected?: boolean;
    invalid?: boolean;
    onSelect: (event?: ReactMouseEvent) => void;
    onDisconnect?: () => void;
    onContextMenu?: (event: ReactMouseEvent<SVGPathElement>) => void;
}

function areConnectionPathPropsEqual(prev: ConnectionPathProps, next: ConnectionPathProps): boolean {
    return (
        prev.connection.id === next.connection.id &&
        prev.active === next.active &&
        prev.isSelected === next.isSelected &&
        prev.invalid === next.invalid &&
        prev.from.position.x === next.from.position.x &&
        prev.from.position.y === next.from.position.y &&
        prev.from.width === next.from.width &&
        prev.from.height === next.from.height &&
        prev.to.position.x === next.to.position.x &&
        prev.to.position.y === next.to.position.y &&
        prev.to.width === next.to.width &&
        prev.to.height === next.to.height
    );
}

function ConnectionPathInner({
    connection,
    from,
    to,
    viewport,
    active,
    isSelected = false,
    invalid = false,
    onSelect,
    onDisconnect,
    onContextMenu,
}: ConnectionPathProps) {
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const [isHovered, setIsHovered] = useState(false);
    const [hoverScale, setHoverScale] = useState<number | null>(null);
    const cutFiredRef = useRef(false);

    const curve = useMemo<CubicBezierCurve>(
        () => getConnectionBezierCurve(from, to),
        [from.position.x, from.position.y, from.width, from.height, to.position.x, to.position.y, to.height],
    );

    const pathD = `M ${curve[0].x} ${curve[0].y} C ${curve[1].x} ${curve[1].y}, ${curve[2].x} ${curve[2].y}, ${curve[3].x} ${curve[3].y}`;
    const midPoint = useMemo(() => getCubicBezierPoint(curve, 0.5), [curve]);

    const safeScale = viewport?.k && viewport.k > 0 ? viewport.k : 1;
    const activeScale = hoverScale && hoverScale > 0 ? hoverScale : safeScale;
    const buttonScale = Math.min(1.25, Math.max(0.6, 1 / activeScale));
    const hoverHitStrokeWidth = Math.min(20, Math.max(12, 12 / activeScale));

    const strokeColor = invalid
        ? "#ef4444"
        : isSelected
          ? "#0ea5e9"
          : isHovered
            ? theme.mode === "dark"
              ? "#a1a1aa"
              : "#71717a"
            : active
              ? "#0ea5e9"
              : theme.mode === "dark"
                ? "#3f3f46"
                : theme.node.muted;
    const strokeWidth = invalid ? 2.5 : isSelected ? 2.5 : isHovered ? 2.2 : active ? 2.2 : 1.8;
    const strokeOpacity = invalid ? 1 : isSelected ? 1 : isHovered ? 0.85 : active ? 0.95 : 0.45;

    const handlePointerMove = (event: ReactPointerEvent<SVGElement>) => {
        setIsHovered(true);
        const svg = event.currentTarget.ownerSVGElement;
        if (svg && svg.getScreenCTM) {
            const ctm = svg.getScreenCTM();
            if (ctm) {
                const liveK = Math.hypot(ctm.a, ctm.b) || ctm.a || 1;
                setHoverScale(liveK);
                return;
            }
        }
        if (viewport?.k) {
            setHoverScale(viewport.k);
        }
    };

    const handlePointerLeave = () => {
        setIsHovered(false);
    };

    const handleCut = (event?: ReactMouseEvent) => {
        if (event && event.button !== 0) return;
        event?.preventDefault();
        event?.stopPropagation();
        if (cutFiredRef.current) return;
        cutFiredRef.current = true;
        onDisconnect?.();
        setTimeout(() => {
            cutFiredRef.current = false;
        }, 300);
    };

    const handleClick = (event: ReactMouseEvent<SVGPathElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        // Alt/Option 单击直接秒切断
        if (event.altKey) {
            handleCut(event);
            return;
        }
        // 双击兜底：快速双击时 event.detail === 2 直接剪断
        if (event.detail === 2) {
            handleCut(event);
            return;
        }
        if (event.detail === 1) {
            onSelect?.(event);
        }
    };

    const handleDoubleClick = (event: ReactMouseEvent<SVGPathElement>) => {
        handleCut(event);
    };

    return (
        <g data-connection-id={connection.id}>
            {/* Expanded hover & click detection hit area */}
            <path
                data-connection-id={connection.id}
                d={pathD}
                stroke="transparent"
                strokeWidth={hoverHitStrokeWidth}
                fill="none"
                style={{ cursor: "pointer", pointerEvents: "stroke" }}
                onPointerEnter={handlePointerMove}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                onPointerDown={(event) => {
                    if (event.button === 0) {
                        event.stopPropagation();
                        if (event.altKey) {
                            event.preventDefault();
                            handleCut(event);
                        }
                    }
                }}
                onClick={handleClick}
                onDoubleClick={handleDoubleClick}
                onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onContextMenu?.(event);
                }}
            >
                <title>双击断开连线</title>
            </path>
            {/* Visual rendered path */}
            <path
                d={pathD}
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeDasharray={invalid ? "6,4" : undefined}
                strokeOpacity={strokeOpacity}
                fill="none"
                style={{
                    filter: invalid
                        ? "drop-shadow(0 0 6px rgba(239, 68, 68, 0.6))"
                        : isSelected
                          ? "drop-shadow(0 0 4px rgba(14, 165, 233, 0.85)) drop-shadow(0 0 8px rgba(14, 165, 233, 0.45))"
                          : active
                            ? "drop-shadow(0 0 4px rgba(14, 165, 233, 0.5))"
                            : undefined,
                    pointerEvents: "none",
                }}
            />

            {/* Midpoint circular delete button appears ONLY when connection is selected */}
            {isSelected ? (
                <g
                    data-connection-id={connection.id}
                    data-connection-delete-button="true"
                    transform={`translate(${midPoint.x}, ${midPoint.y}) scale(${buttonScale})`}
                    style={{ cursor: "pointer", pointerEvents: "all" }}
                    onPointerDown={(event) => {
                        event.stopPropagation();
                        if (event.button === 0) {
                            event.preventDefault();
                            handleCut(event);
                        }
                    }}
                    onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleCut(event);
                    }}
                >
                    <circle r={14} fill="transparent" />
                    <circle
                        r={9}
                        className="fill-red-500 hover:fill-red-600 transition-colors drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]"
                    />
                    <X
                        x={-5}
                        y={-5}
                        size={10}
                        strokeWidth={2.5}
                        className="text-white pointer-events-none"
                    />
                    <title>断开连线 (Delete / Backspace)</title>
                </g>
            ) : null}
        </g>
    );
}

export const ConnectionPath = memo(ConnectionPathInner, areConnectionPathPropsEqual);

export function ActiveConnectionPath({
    node,
    nodes,
    handle,
    mouseWorld,
    target,
}: {
    node?: CanvasNodeData;
    nodes?: CanvasNodeData[];
    handle: ConnectionHandle;
    mouseWorld: Position;
    target?: CanvasNodeData;
}) {
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const activeNodes = (nodes && nodes.length > 0 ? nodes : node ? [node] : []).filter(Boolean);
    if (activeNodes.length === 0) return null;

    return (
        <g>
            {activeNodes.map((activeNode) => {
                const startX = handle.handleType === "source" ? activeNode.position.x + activeNode.width + CANVAS_HANDLE_OFFSET : mouseWorld.x;
                const startY = handle.handleType === "source" ? activeNode.position.y + activeNode.height / 2 : mouseWorld.y;
                const endX = handle.handleType === "source" ? mouseWorld.x : activeNode.position.x - CANVAS_HANDLE_OFFSET;
                const endY = handle.handleType === "source" ? mouseWorld.y : activeNode.position.y + activeNode.height / 2;
                const snappedStartX = handle.handleType === "target" && target ? target.position.x + target.width + CANVAS_HANDLE_OFFSET : startX;
                const snappedStartY = handle.handleType === "target" && target ? target.position.y + target.height / 2 : startY;
                const snappedEndX = handle.handleType === "source" && target ? target.position.x - CANVAS_HANDLE_OFFSET : endX;
                const snappedEndY = handle.handleType === "source" && target ? target.position.y + target.height / 2 : endY;
                const distance = Math.abs(snappedEndX - snappedStartX);
                const pathD = `M ${snappedStartX} ${snappedStartY} C ${snappedStartX + distance * 0.5} ${snappedStartY}, ${snappedEndX - distance * 0.5} ${snappedEndY}, ${snappedEndX} ${snappedEndY}`;

                return (
                    <path
                        key={activeNode.id}
                        d={pathD}
                        stroke="#0ea5e9"
                        strokeWidth="2.2"
                        fill="none"
                        strokeDasharray="5,5"
                        style={{
                            filter: "drop-shadow(0 0 6px rgba(14, 165, 233, 0.6))",
                            pointerEvents: "none",
                        }}
                    />
                );
            })}
        </g>
    );
}
