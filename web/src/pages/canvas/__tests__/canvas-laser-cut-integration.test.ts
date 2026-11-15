import { describe, expect, it } from "vitest";

import {
    doesSegmentIntersectBezierCurve,
    getConnectionBezierCurve,
} from "@/lib/canvas/canvas-node-geometry";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData } from "@/types/canvas";

describe("Canvas Laser Cut Tool Integration Logic", () => {
    it("一次划线能够准确穿透并批量识别多条交叉连线", () => {
        const sourceNode: CanvasNodeData = {
            id: "src",
            type: CanvasNodeType.Video,
            title: "Source",
            position: { x: 100, y: 100 },
            width: 200,
            height: 100,
        };
        const targetNode1: CanvasNodeData = {
            id: "target-1",
            type: CanvasNodeType.Video,
            title: "Target 1",
            position: { x: 600, y: 50 },
            width: 200,
            height: 100,
        };
        const targetNode2: CanvasNodeData = {
            id: "target-2",
            type: CanvasNodeType.Video,
            title: "Target 2",
            position: { x: 600, y: 200 },
            width: 200,
            height: 100,
        };
        const targetNode3: CanvasNodeData = {
            id: "target-3",
            type: CanvasNodeType.Video,
            title: "Target 3",
            position: { x: 600, y: 350 },
            width: 200,
            height: 100,
        };

        const connections: CanvasConnection[] = [
            { id: "c1", fromNodeId: "src", toNodeId: "target-1" },
            { id: "c2", fromNodeId: "src", toNodeId: "target-2" },
            { id: "c3", fromNodeId: "src", toNodeId: "target-3" },
        ];

        const nodeMap = new Map([
            ["src", sourceNode],
            ["target-1", targetNode1],
            ["target-2", targetNode2],
            ["target-3", targetNode3],
        ]);

        // 一条纵向切割线，跨越 y = 0 到 y = 300 (切穿 c1 和 c2，但未切到 c3)
        const cutLine1 = {
            start: { x: 450, y: 0 },
            end: { x: 450, y: 260 },
        };

        const cutIds1 = connections
            .filter((conn) => {
                const from = nodeMap.get(conn.fromNodeId)!;
                const to = nodeMap.get(conn.toNodeId)!;
                const curve = getConnectionBezierCurve(from, to);
                return doesSegmentIntersectBezierCurve(cutLine1.start, cutLine1.end, curve);
            })
            .map((c) => c.id);

        expect(cutIds1).toEqual(["c1", "c2"]);

        // 一条更长的纵向割线切穿所有三条连线 (y = 0 到 y = 450)
        const cutLine2 = {
            start: { x: 450, y: 0 },
            end: { x: 450, y: 450 },
        };

        const cutIds2 = connections
            .filter((conn) => {
                const from = nodeMap.get(conn.fromNodeId)!;
                const to = nodeMap.get(conn.toNodeId)!;
                const curve = getConnectionBezierCurve(from, to);
                return doesSegmentIntersectBezierCurve(cutLine2.start, cutLine2.end, curve);
            })
            .map((c) => c.id);

        expect(cutIds2).toEqual(["c1", "c2", "c3"]);
    });
});
