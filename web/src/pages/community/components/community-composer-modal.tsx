import { useMemo, useState } from "react";
import { Alert, Button, Input, Modal, Segmented, Select, Tag } from "antd";

import type { WorkflowCategory } from "@/stores/use-config-store";
import {
    COMMUNITY_BOARDS,
    TAG_DIMENSIONS,
    validateStandardWorkflowJson,
} from "../community-repository";
import type {
    CommunityBoardId,
    CommunityPostKind,
    NewPostDraft,
    TagDimensionKey,
} from "../community-types";

interface CommunityComposerModalProps {
    open: boolean;
    onClose: () => void;
    onPublish: (draft: NewPostDraft) => void;
}

type ComposerMode = "asset" | "article" | "qa";

const MODE_DEFAULTS: Record<ComposerMode, { board: CommunityBoardId; kind: CommunityPostKind }> = {
    asset: { board: "square", kind: "showcase" },
    article: { board: "knowledge", kind: "article" },
    qa: { board: "qa_events", kind: "qa" },
};

const WORKFLOW_CATEGORIES: Array<{ label: string; value: WorkflowCategory }> = [
    { label: "文生图 (t2i)", value: "t2i" },
    { label: "图生图 (i2i)", value: "i2i" },
    { label: "局部重绘 (inpaint)", value: "inpaint" },
    { label: "全能参考视频 (omniVideo)", value: "omniVideo" },
    { label: "首尾帧视频 (frameVideo)", value: "frameVideo" },
    { label: "音乐音频 (audio)", value: "audio" },
    { label: "人脸修复 (faceRefine)", value: "faceRefine" },
    { label: "深度视频 (depthVideo)", value: "depthVideo" },
];

export function CommunityComposerModal({ open, onClose, onPublish }: CommunityComposerModalProps) {
    const [mode, setMode] = useState<ComposerMode>("asset");
    const [board, setBoard] = useState<CommunityBoardId>("square");
    const [title, setTitle] = useState("");
    const [summary, setSummary] = useState("");
    const [markdown, setMarkdown] = useState("");
    const [workflowJsonText, setWorkflowJsonText] = useState("");
    const [workflowCategory, setWorkflowCategory] = useState<WorkflowCategory>("t2i");
    const [minVram, setMinVram] = useState("12 GB");
    const [selectedTags, setSelectedTags] = useState<Partial<Record<TagDimensionKey, string[]>>>({});
    const [topicInput, setTopicInput] = useState("");
    const [topics, setTopics] = useState<string[]>([]);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const workflowCheck = useMemo(() => {
        if (!workflowJsonText.trim()) return null;
        try {
            const parsed = JSON.parse(workflowJsonText) as unknown;
            return validateStandardWorkflowJson(parsed);
        } catch {
            return { valid: false, slots: [], error: "工作流 JSON 语法无效，请确认上传标准 ComfyUI API JSON。" };
        }
    }, [workflowJsonText]);

    const handleModeChange = (nextMode: ComposerMode) => {
        setMode(nextMode);
        setBoard(MODE_DEFAULTS[nextMode].board);
        setSubmitError(null);
    };

    const toggleDimTag = (dim: TagDimensionKey, tag: string) => {
        setSelectedTags((prev) => {
            const current = prev[dim] ?? [];
            const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
            return { ...prev, [dim]: next };
        });
    };

    const handleAddTopic = () => {
        const clean = topicInput.trim().replace(/^#+/, "");
        if (clean && !topics.includes(clean)) {
            setTopics((prev) => [...prev, clean]);
        }
        setTopicInput("");
    };

    const resetForm = () => {
        setTitle("");
        setSummary("");
        setMarkdown("");
        setWorkflowJsonText("");
        setSelectedTags({});
        setTopics([]);
        setSubmitError(null);
    };

    const handleSubmit = () => {
        if (!title.trim() || !summary.trim()) return;
        setSubmitError(null);
        try {
            onPublish({
                board,
                kind: MODE_DEFAULTS[mode].kind,
                title,
                summary,
                markdown: mode === "article" ? markdown || `## ${title}\n\n${summary}` : undefined,
                tags: selectedTags,
                topics,
                workflowJsonText: workflowJsonText.trim() || undefined,
                workflowCategory,
                minVram,
            });
            resetForm();
        } catch (err: unknown) {
            setSubmitError(err instanceof Error ? err.message : String(err));
        }
    };

    return (
        <Modal
            title="发布社区内容"
            open={open}
            onCancel={onClose}
            width={740}
            footer={[
                <Button key="cancel" onClick={onClose}>
                    取消
                </Button>,
                <Button
                    key="submit"
                    type="primary"
                    disabled={!title.trim() || !summary.trim()}
                    onClick={handleSubmit}
                >
                    发布到社区
                </Button>,
            ]}
        >
            <div className="space-y-4 pt-2">
                <Segmented
                    block
                    value={mode}
                    onChange={(val) => handleModeChange(val as ComposerMode)}
                    options={[
                        { label: "作品 / 模板 / 工作流分享", value: "asset" },
                        { label: "AI & 大模型知识长文", value: "article" },
                        { label: "问答 / 报错求助", value: "qa" },
                    ]}
                />

                {submitError && <Alert type="error" showIcon title={submitError} />}

                <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                        <div className="mb-1 text-xs font-medium text-stone-500">所属板块</div>
                        <Select
                            className="w-full"
                            value={board}
                            onChange={(v) => setBoard(v)}
                            options={COMMUNITY_BOARDS.map((b) => ({ label: b.shortLabel, value: b.id }))}
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <div className="mb-1 text-xs font-medium text-stone-500">标题</div>
                        <Input
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="例如：用本地 Qwen3 + MCP 自动搭建分镜画布"
                        />
                    </div>
                </div>

                <div>
                    <div className="mb-1 text-xs font-medium text-stone-500">
                        {mode === "qa" ? "问题描述与环境说明（显卡/报错日志）" : "内容简介 / 核心要点"}
                    </div>
                    <Input.TextArea
                        rows={2}
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                        placeholder="简要概括核心亮点、适用硬件或遇到的问题..."
                    />
                </div>

                {mode === "article" && (
                    <div>
                        <div className="mb-1 text-xs font-medium text-stone-500">Markdown 正文（支持标题大纲与代码块）</div>
                        <Input.TextArea
                            rows={5}
                            value={markdown}
                            onChange={(e) => setMarkdown(e.target.value)}
                            placeholder={"## 1. 背景与原理\n\n写下你的大模型知识笔记或实战步骤..."}
                        />
                    </div>
                )}

                {mode === "asset" && (
                    <div className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                                附带标准 ComfyUI 工作流 JSON（可选，需包含 _meta.title 槽位）
                            </span>
                            <div className="flex items-center gap-2">
                                <Select
                                    size="small"
                                    className="w-40"
                                    value={workflowCategory}
                                    options={WORKFLOW_CATEGORIES}
                                    onChange={(v) => setWorkflowCategory(v)}
                                />
                                <Input
                                    size="small"
                                    className="w-24"
                                    value={minVram}
                                    onChange={(e) => setMinVram(e.target.value)}
                                    placeholder="显存要求"
                                />
                            </div>
                        </div>
                        <Input.TextArea
                            rows={3}
                            value={workflowJsonText}
                            onChange={(e) => {
                                setWorkflowJsonText(e.target.value);
                                setSubmitError(null);
                            }}
                            placeholder='粘贴 ComfyUI API JSON（节点中需包含 "_meta": { "title": "prompt" } 等标准槽位）'
                        />
                        {workflowCheck && (
                            <Alert
                                type={workflowCheck.valid ? "success" : "warning"}
                                showIcon
                                title={
                                    workflowCheck.valid
                                        ? `槽位校验通过：${workflowCheck.slots.join("、")}`
                                        : workflowCheck.error
                                }
                            />
                        )}
                    </div>
                )}

                <div className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                    <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">多维结构化标签</div>
                    <div className="space-y-2">
                        {TAG_DIMENSIONS.slice(0, 4).map((dim) => (
                            <div key={dim.key} className="flex flex-wrap items-center gap-1.5">
                                <span className="w-24 shrink-0 text-[11px] text-stone-400">{dim.label}</span>
                                {dim.tags.slice(0, 6).map((tag) => {
                                    const active = (selectedTags[dim.key] ?? []).includes(tag);
                                    return (
                                        <button
                                            key={tag}
                                            type="button"
                                            onClick={() => toggleDimTag(dim.key, tag)}
                                            className={`cursor-pointer rounded px-2 py-0.5 text-[11px] transition ${
                                                active
                                                    ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                                                    : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300"
                                            }`}
                                        >
                                            {tag}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Input
                        size="small"
                        className="w-48"
                        value={topicInput}
                        onChange={(e) => setTopicInput(e.target.value)}
                        onPressEnter={handleAddTopic}
                        placeholder="添加自由 #话题 后回车"
                    />
                    <Button size="small" onClick={handleAddTopic}>
                        添加话题
                    </Button>
                    {topics.map((tp) => (
                        <Tag
                            key={tp}
                            closable
                            color="blue"
                            onClose={() => setTopics((prev) => prev.filter((item) => item !== tp))}
                        >
                            #{tp}
                        </Tag>
                    ))}
                </div>
            </div>
        </Modal>
    );
}
