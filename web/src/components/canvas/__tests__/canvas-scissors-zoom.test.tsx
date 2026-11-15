import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectionPath } from "../canvas-connections";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData, type ViewportTransform } from "@/types/canvas";

vi.mock("@/stores/use-theme-store", () => ({
    useThemeStore: (selector: (state: { theme: "light" }) => unknown) => selector({ theme: "light" }),
}));

describe("ConnectionPath Interaction & Midpoint Delete Button", () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
        const svgProto = (window as any).SVGSVGElement?.prototype || (window as any).SVGElement?.prototype;
        if (svgProto) {
            svgProto.getScreenCTM = () =>
                ({
                    a: 1,
                    b: 0,
                    c: 0,
                    d: 1,
                    e: 0,
                    f: 0,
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

    it("普通悬停绝不出现随鼠剪刀或删除按钮，保持画布清爽安静", async () => {
        await act(async () => {
            root.render(
                <svg>
                    <ConnectionPath
                        connection={connection}
                        from={fromNode}
                        to={toNode}
                        viewport={{ x: 0, y: 0, k: 1 }}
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
        expect(hitPath).toBeTruthy();

        // 鼠标在连线上移动
        await act(async () => {
            hitPath.dispatchEvent(
                new PointerEvent("pointermove", {
                    clientX: 400,
                    clientY: 100,
                    bubbles: true,
                }),
            );
        });

        // 绝不出现任何随鼠剪刀或删除按钮
        expect(container.querySelector('g[data-connection-scissors="true"]')).toBeNull();
        expect(container.querySelector('g[data-connection-delete-button="true"]')).toBeNull();
    });

    it("选中连线（isSelected: true）时在几何中点显示轻量删除圆钮，且支持点击断开", async () => {
        const onDisconnect = vi.fn();

        await act(async () => {
            root.render(
                <svg>
                    <ConnectionPath
                        connection={connection}
                        from={fromNode}
                        to={toNode}
                        viewport={{ x: 0, y: 0, k: 1 }}
                        active={false}
                        isSelected={true}
                        invalid={false}
                        onSelect={() => {}}
                        onDisconnect={onDisconnect}
                        onContextMenu={() => {}}
                    />
                </svg>,
            );
        });

        const deleteButton = container.querySelector<SVGGElement>('g[data-connection-delete-button="true"]');
        expect(deleteButton).toBeTruthy();

        // 按钮在贝塞尔几何正中点
        const transform = deleteButton?.getAttribute("transform") || "";
        expect(transform).toContain("scale(1)");

        // 点击删除按钮触发 onDisconnect
        await act(async () => {
            deleteButton?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        });
        expect(onDisconnect).toHaveBeenCalledTimes(1);
    });

    it("按住 Option/Alt 单击连线直接秒切断", async () => {
        const onDisconnect = vi.fn();

        await act(async () => {
            root.render(
                <svg>
                    <ConnectionPath
                        connection={connection}
                        from={fromNode}
                        to={toNode}
                        viewport={{ x: 0, y: 0, k: 1 }}
                        active={false}
                        isSelected={false}
                        invalid={false}
                        onSelect={() => {}}
                        onDisconnect={onDisconnect}
                        onContextMenu={() => {}}
                    />
                </svg>,
            );
        });

        const hitPath = container.querySelector<SVGPathElement>('path[stroke="transparent"]')!;

        // Alt + Click
        await act(async () => {
            hitPath.dispatchEvent(
                new MouseEvent("click", {
                    bubbles: true,
                    cancelable: true,
                    altKey: true,
                    button: 0,
                }),
            );
        });
        expect(onDisconnect).toHaveBeenCalledTimes(1);
    });

    it("快速双击连线兜底断开连线", async () => {
        const onDisconnect = vi.fn();

        await act(async () => {
            root.render(
                <svg>
                    <ConnectionPath
                        connection={connection}
                        from={fromNode}
                        to={toNode}
                        viewport={{ x: 0, y: 0, k: 1 }}
                        active={false}
                        isSelected={false}
                        invalid={false}
                        onSelect={() => {}}
                        onDisconnect={onDisconnect}
                        onContextMenu={() => {}}
                    />
                </svg>,
            );
        });

        const hitPath = container.querySelector<SVGPathElement>('path[stroke="transparent"]')!;

        await act(async () => {
            hitPath.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, button: 0 }));
        });
        expect(onDisconnect).toHaveBeenCalledTimes(1);
    });
});
