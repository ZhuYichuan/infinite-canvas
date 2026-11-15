import { describe, expect, it } from "vitest";

import {
    doLineSegmentsIntersect,
    doesSegmentIntersectBezierCurve,
    getConnectionBezierCurve,
} from "@/lib/canvas/canvas-node-geometry";
import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

describe("canvas-laser-cut-geometry", () => {
    it("doLineSegmentsIntersect 正确判定线段相交", () => {
        // 十字相交
        expect(
            doLineSegmentsIntersect(
                { x: 0, y: 10 },
                { x: 10, y: 10 },
                { x: 5, y: 0 },
                { x: 5, y: 20 },
            ),
        ).toBe(true);

        // 平行线不相交
        expect(
            doLineSegmentsIntersect(
                { x: 0, y: 0 },
                { x: 10, y: 0 },
                { x: 0, y: 5 },
                { x: 10, y: 5 },
            ),
        ).toBe(false);

        // 不相交线段
        expect(
            doLineSegmentsIntersect(
                { x: 0, y: 0 },
                { x: 5, y: 5 },
                { x: 6, y: 0 },
                { x: 10, y: 0 },
            ),
        ).toBe(false);
    });

    it("doesSegmentIntersectBezierCurve 正确判定切割线穿过连线贝塞尔曲线", () => {
        const fromNode: CanvasNodeData = {
            id: "node-1",
            type: CanvasNodeType.Video,
            title: "Node 1",
            position: { x: 100, y: 100 },
            width: 200,
            height: 100,
        };
        const toNode: CanvasNodeData = {
            id: "node-2",
            type: CanvasNodeType.Video,
            title: "Node 2",
            position: { x: 500, y: 100 },
            width: 200,
            height: 100,
        };

        const curve = getConnectionBezierCurve(fromNode, toNode);

        // 垂直切割线穿过连线中段 (x: 400, y 从 0 到 300)
        expect(
            doesSegmentIntersectBezierCurve(
                { x: 400, y: 0 },
                { x: 400, y: 300 },
                curve,
            ),
        ).toBe(true);

        // 切割线在远离连线的地方
        expect(
            doesSegmentIntersectBezierCurve(
                { x: 0, y: 0 },
                { x: 50, y: 50 },
                curve,
            ),
        ).toBe(false);

        // 切割线在连线上方不相交
        expect(
            doesSegmentIntersectBezierCurve(
                { x: 300, y: 0 },
                { x: 500, y: 0 },
                curve,
            ),
        ).toBe(false);
    });
});
