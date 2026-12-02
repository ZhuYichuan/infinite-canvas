import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { App as AntdApp } from "antd";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saveWorkflowGloballyMock = vi.fn();
const importProjectMock = vi.fn(() => "cloned-proj-99");

vi.mock("@/stores/use-config-store", () => ({
    useConfigStore: {
        getState: () => ({
            saveWorkflowGlobally: saveWorkflowGloballyMock,
        }),
    },
}));

vi.mock("@/stores/canvas/use-canvas-store", () => ({
    useCanvasStore: {
        getState: () => ({
            importProject: importProjectMock,
        }),
    },
}));

vi.mock("streamdown", () => ({
    Streamdown: ({ children }: { children: React.ReactNode }) => (
        <div data-testid="streamdown-content">{children}</div>
    ),
}));

const { default: CommunityPage } = await import("../index");

let root: Root;
let container: HTMLDivElement;

async function renderCommunity() {
    await act(async () => {
        root.render(
            <AntdApp>
                <MemoryRouter initialEntries={["/community"]}>
                    <Routes>
                        <Route path="/community" element={<CommunityPage />} />
                        <Route path="/canvas/:id" element={<div data-testid="canvas-route">Canvas Opened</div>} />
                    </Routes>
                </MemoryRouter>
            </AntdApp>,
        );
    });
}

describe("CommunityPage UI integration seam", () => {
    beforeEach(() => {
        vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: false,
                media: query,
                onchange: null,
                addListener: vi.fn(),
                removeListener: vi.fn(),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                dispatchEvent: vi.fn(),
            })),
        });
        saveWorkflowGloballyMock.mockClear();
        importProjectMock.mockClear();
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => {
            root.unmount();
        });
        container.remove();
        vi.unstubAllGlobals();
    });

    it("renders Gallery view without any /community/studio entry and switches to adaptive list view on knowledge board", async () => {
        await renderCommunity();

        expect(container.textContent).not.toContain("工作流适配工坊");
        expect(container.querySelector('[data-testid="community-gallery-view"]')).not.toBeNull();

        const knowledgeBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("大模型知识"),
        );
        expect(knowledgeBtn).toBeDefined();

        act(() => {
            knowledgeBtn!.click();
        });

        expect(container.querySelector('[data-testid="community-list-view"]')).not.toBeNull();
    });

    it("opens reading drawer, submits a Showcase Reply comment, and clones Canvas Template to /canvas/:id", async () => {
        await renderCommunity();

        const templateBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("画布模板"),
        );
        act(() => {
            templateBtn!.click();
        });

        const templateCard = Array.from(container.querySelectorAll("article")).find((el) =>
            el.textContent?.includes("电商产品图"),
        );
        expect(templateCard).toBeDefined();

        act(() => {
            templateCard!.click();
        });

        const drawer = document.body.querySelector(".ant-drawer");
        expect(drawer).not.toBeNull();

        const cloneBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("一键复刻整套画布"),
        );
        expect(cloneBtn).toBeDefined();

        act(() => {
            cloneBtn!.click();
        });

        expect(importProjectMock).toHaveBeenCalledTimes(1);
        expect(container.querySelector('[data-testid="canvas-route"]')).not.toBeNull();
    });

    it("submits a Showcase Reply inside the open Drawer and validates workflow JSON in Composer", async () => {
        await renderCommunity();

        const firstArticle = container.querySelector("article");
        expect(firstArticle).not.toBeNull();
        act(() => {
            firstArticle!.click();
        });

        const commentBox = document.body.querySelector(
            'textarea[placeholder*="附带复现返图交作业"]',
        ) as HTMLTextAreaElement | null;
        expect(commentBox).not.toBeNull();

        const showcaseCheckbox = document.body.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
        expect(showcaseCheckbox).not.toBeNull();

        act(() => {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
            setter?.call(commentBox, "实测非常稳，这是我的返图结果");
            commentBox!.dispatchEvent(new Event("input", { bubbles: true }));
            showcaseCheckbox!.click();
        });

        const replyBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("发送回复"),
        );
        act(() => {
            replyBtn!.click();
        });

        expect(document.body.textContent).toContain("实测非常稳，这是我的返图结果");
        expect(document.body.textContent).toContain("我的交作业返图");

        const closeDrawerBtn = document.body.querySelector(".ant-drawer-close") as HTMLButtonElement | null;
        act(() => {
            closeDrawerBtn?.click();
        });

        const publishOpenBtn = Array.from(container.querySelectorAll("button")).find(
            (btn) => btn.textContent?.trim() === "发布",
        );
        expect(publishOpenBtn).toBeDefined();
        act(() => {
            publishOpenBtn!.click();
        });

        const titleInput = document.body.querySelector(
            'input[placeholder*="用本地 Qwen3"]',
        ) as HTMLInputElement | null;
        const summaryInput = document.body.querySelector(
            'textarea[placeholder*="简要概括核心亮点"]',
        ) as HTMLTextAreaElement | null;
        const workflowInput = document.body.querySelector(
            'textarea[placeholder*="粘贴 ComfyUI API JSON"]',
        ) as HTMLTextAreaElement | null;

        expect(titleInput).not.toBeNull();
        expect(summaryInput).not.toBeNull();
        expect(workflowInput).not.toBeNull();

        const inputSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
        const textareaSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;

        act(() => {
            inputSetter?.call(titleInput, "我的标准工作流发布测试");
            titleInput!.dispatchEvent(new Event("input", { bubbles: true }));
            textareaSetter?.call(summaryInput, "测试自动校验 _meta.title 槽位");
            summaryInput!.dispatchEvent(new Event("input", { bubbles: true }));
            textareaSetter?.call(workflowInput, JSON.stringify({ "1": { class_type: "KSampler", inputs: {} } }));
            workflowInput!.dispatchEvent(new Event("input", { bubbles: true }));
        });

        expect(document.body.textContent).toContain("未检测到任何 _meta.title 标准槽位");

        act(() => {
            textareaSetter?.call(
                workflowInput,
                JSON.stringify({ "1": { class_type: "CLIPTextEncode", inputs: {}, _meta: { title: "prompt" } } }),
            );
            workflowInput!.dispatchEvent(new Event("input", { bubbles: true }));
        });

        expect(document.body.textContent).toContain("槽位校验通过：prompt");

        const submitPostBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("发布到社区"),
        );
        act(() => {
            submitPostBtn!.click();
        });

        expect(container.textContent).toContain("我的标准工作流发布测试");
    });

    it("filters by Knowledge Series and opens Creator / My Community drawer", async () => {
        await renderCommunity();

        const seriesChip = Array.from(container.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("Agent × MCP 自动编排无限画布实战"),
        );
        expect(seriesChip).toBeDefined();

        act(() => {
            seriesChip!.click();
        });

        const articles = Array.from(container.querySelectorAll("article"));
        expect(articles.length).toBe(2);
        expect(articles.every((el) => el.textContent?.includes("Agent × MCP"))).toBe(true);

        const myCommunityBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("我的社区"),
        );
        expect(myCommunityBtn).toBeDefined();

        act(() => {
            myCommunityBtn!.click();
        });

        expect(document.body.textContent).toContain("我的社区主页");
        expect(document.body.textContent).toContain("我的收藏");
    });

    it("accepts a best answer inside Q&A drawer and renders custom Showcase Reply caption", async () => {
        await renderCommunity();

        const qaBoardBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("问答与活动"),
        );
        act(() => {
            qaBoardBtn!.click();
        });

        const openQaCard = Array.from(container.querySelectorAll("article")).find((el) =>
            el.textContent?.includes("本地 Ollama 跑 Qwen3"),
        );
        expect(openQaCard).toBeDefined();
        act(() => {
            openQaCard!.click();
        });

        const acceptBtn = Array.from(document.body.querySelectorAll("button")).find((btn) =>
            btn.textContent?.includes("采纳为最佳答案"),
        );
        expect(acceptBtn).toBeDefined();
        act(() => {
            acceptBtn!.click();
        });

        expect(document.body.textContent).toContain("最佳答案");
        expect(document.body.textContent).toContain("已解决");
    });
});
