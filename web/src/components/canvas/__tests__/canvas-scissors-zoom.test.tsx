import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectionPath } from "../canvas-connections";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData, type ViewportTransform } from "@/types/canvas";

vi.mock("@/stores/use-theme-store", () => ({
    useThemeStore: (selector: (state: { theme: "light" }) => unknown) => selector({ theme: "light" }),
}));

describe("ConnectionPath Scissors Zoom & Scale Diagnostic", () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
        const svgProto = (window as any).SVGSVGElement?.prototype || (window as any).SVGElement?.prototype;
        if (svgProto) {
            svgProto.getScreenCTM = () =>
                ({
                    inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
                }) as any;
            svgProto.createSVGPoint = () =>
                ({
                    x: 0,
                    y: 0,
                    matrixTransform(_matrix: any) {
                        return { x: this.x, y: this.y };
                    },
                }) as any;
        }

        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        vi.restoreAllMocks();
    });

    it("reproduces enormous scissors scale when zoom changes or when zoomed out", async () => {
        const fromNode: CanvasNodeData = {
            id: "node-1",
            type: CanvasNodeType.Video,
            title: "From Video",
            position: { x: 100, y: 100 },
            width: 420,
            height: 236,
        };
        const toNode: CanvasNodeData = {
            id: "node-2",
            type: CanvasNodeType.Video,
            title: "To Video",
            position: { x: 800, y: 100 },
            width: 420,
            height: 236,
        };
        const connection: CanvasConnection = {
            id: "conn-1",
            fromNodeId: "node-1",
            toNodeId: "node-2",
        };

        const Wrapper = ({ viewport }: { viewport: ViewportTransform }) => (
            <svg>
                <ConnectionPath
                    connection={connection}
                    from={fromNode}
                    to={toNode}
                    viewport={viewport}
                    active={false}
                    isSelected={false}
                    invalid={false}
                    onSelect={() => {}}
                    onDisconnect={() => {}}
                    onContextMenu={() => {}}
                />
            </svg>
        );

        // 1. Initial mount at small zoom (e.g. k = 0.25, user zoomed out viewing graph)
        await act(async () => {
            root.render(<Wrapper viewport={{ x: 0, y: 0, k: 0.25 }} />);
        });

        // 2. User zooms in to normal 100% (k = 1.0)
        await act(async () => {
            root.render(<Wrapper viewport={{ x: 0, y: 0, k: 1.0 }} />);
        });

        // 3. User hovers over the connection line to display the scissors
        const hitPath = container.querySelector<SVGPathElement>('path[stroke="transparent"]')!;
        expect(hitPath).toBeTruthy();

        await act(async () => {
            hitPath.dispatchEvent(
                new PointerEvent("pointermove", {
                    clientX: 400,
                    clientY: 100,
                    bubbles: true,
                }),
            );
        });

        const scissorsGroup = container.querySelector<SVGGElement>('g[data-connection-scissors="true"]');
        expect(scissorsGroup).toBeTruthy();

        const transform = scissorsGroup?.getAttribute("transform") || "";
        console.log("[DEBUG-TEST] Scissors transform after zooming from 0.25 to 1.0:", transform);

        // At zoom 1.0, the scale should be 1 (or close to 1).
        // If the stale memo bug occurs, scale is 1 / 0.25 = 4!
        const scaleMatch = transform.match(/scale\(([^)]+)\)/);
        const scale = scaleMatch ? parseFloat(scaleMatch[1]) : 1;

        // At k = 1.0, the scale must be 1, NOT 4!
        expect(scale).toBeCloseTo(1, 1);
    });

    it("clamps scissors scale to 1.25 when zoomed out far to prevent gigantic icon", async () => {
        const fromNode: CanvasNodeData = {
            id: "node-1",
            type: CanvasNodeType.Video,
            title: "From Video",
            position: { x: 100, y: 100 },
            width: 420,
            height: 236,
        };
        const toNode: CanvasNodeData = {
            id: "node-2",
            type: CanvasNodeType.Video,
            title: "To Video",
            position: { x: 800, y: 100 },
            width: 420,
            height: 236,
        };
        const connection: CanvasConnection = {
            id: "conn-1",
            fromNodeId: "node-1",
            toNodeId: "node-2",
        };

        const svgProto = (window as any).SVGSVGElement?.prototype || (window as any).SVGElement?.prototype;
        if (svgProto) {
            svgProto.getScreenCTM = () =>
                ({
                    a: 0.1,
                    b: 0,
                    c: 0,
                    d: 0.1,
                    e: 0,
                    f: 0,
                    inverse: () => ({ a: 10, b: 0, c: 0, d: 10, e: 0, f: 0 }),
                }) as any;
        }

        await act(async () => {
            root.render(
                <svg>
                    <ConnectionPath
                        connection={connection}
                        from={fromNode}
                        to={toNode}
                        viewport={{ x: 0, y: 0, k: 0.1 }}
                        active={false}
                        isSelected={false}
                        invalid={false}
                        onSelect={() => {}}
                        onDisconnect={() => {}}
                        onContextMenu={() => {}}
                    />
                </svg>,
            );
        });

        const hitPath = container.querySelector<SVGPathElement>('path[stroke="transparent"]')!;
        await act(async () => {
            hitPath.dispatchEvent(
                new PointerEvent("pointermove", {
                    clientX: 400,
                    clientY: 100,
                    bubbles: true,
                }),
            );
        });

        const scissorsGroup = container.querySelector<SVGGElement>('g[data-connection-scissors="true"]');
        expect(scissorsGroup).toBeTruthy();

        const transform = scissorsGroup?.getAttribute("transform") || "";
        const scaleMatch = transform.match(/scale\(([^)]+)\)/);
        const scale = scaleMatch ? parseFloat(scaleMatch[1]) : 1;

        // Even at k = 0.1 (where 1/k = 10), scale must be clamped to 1.25 max!
        expect(scale).toBe(1.25);

        // Pointer leave should dismiss scissors
        await act(async () => {
            hitPath.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, cancelable: true, relatedTarget: document.body }));
            hitPath.dispatchEvent(new PointerEvent("pointerleave", { bubbles: false, cancelable: true, relatedTarget: document.body }));
        });
        expect(container.querySelector('g[data-connection-scissors="true"]')).toBeNull();
    });
});
