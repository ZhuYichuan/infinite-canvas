import { useMemo, useRef, useState } from "react";
import { Alert, Button, Input, Modal, Segmented, Select, Tag } from "antd";
import { FileUp, ImagePlus, Plus, Trash2 } from "lucide-react";

import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import type { WorkflowCategory } from "@/stores/use-config-store";
import {
    COMMUNITY_BOARDS,
    SERIES_COLLECTIONS,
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

type ComposerMode = "asset" | "template" | "article" | "qa_poll";

const MODE_DEFAULTS: Record<ComposerMode, { board: CommunityBoardId; kind: CommunityPostKind }> = {
    asset: { board: "square", kind: "showcase" },
    template: { board: "templates", kind: "template" },
    article: { board: "knowledge", kind: "article" },
    qa_poll: { board: "qa_events", kind: "qa" },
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

function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("读取图片文件失败"));
        reader.readAsDataURL(file);
    });
}

function ImageSourceField({
    label,
    uploadLabel,
    value,
    placeholder,
    onChange,
}: {
    label: string;
    uploadLabel: string;
    value: string;
    placeholder: string;
    onChange: (next: string) => void;
}) {
    const fileRef = useRef<HTMLInputElement>(null);
    return (
        <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-stone-500">
                <span>{label}</span>
                <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1 text-blue-600 hover:underline"
                >
                    <ImagePlus className="size-3.5" />
                    {uploadLabel}
                </button>
            </div>
            <Input size="small" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
            <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) onChange(await readFileAsDataUrl(file));
                    e.target.value = "";
                }}
            />
        </div>
    );
}

export function CommunityComposerModal({ open, onClose, onPublish }: CommunityComposerModalProps) {
    const [mode, setMode] = useState<ComposerMode>("asset");
    const [board, setBoard] = useState<CommunityBoardId>("square");
    const [title, setTitle] = useState("");
    const [summary, setSummary] = useState("");
    const [markdown, setMarkdown] = useState("");
    const [seriesTitle, setSeriesTitle] = useState<string | undefined>(undefined);

    const [coverImageUrl, setCoverImageUrl] = useState("");
    const [beforeImageUrl, setBeforeImageUrl] = useState("");

    const [workflowJsonText, setWorkflowJsonText] = useState("");
    const [workflowCategory, setWorkflowCategory] = useState<WorkflowCategory>("t2i");
    const [minVram, setMinVram] = useState("12 GB");

    const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(undefined);
    const [templateRequiredNodes, setTemplateRequiredNodes] = useState("");
    const [templateRequiredModels, setTemplateRequiredModels] = useState("");

    const [qaOrPollKind, setQaOrPollKind] = useState<"qa" | "poll">("qa");
    const [pollOptions, setPollOptions] = useState<string[]>(["选项一", "选项二"]);

    const [selectedTags, setSelectedTags] = useState<Partial<Record<TagDimensionKey, string[]>>>({});
    const [showAllTagDims, setShowAllTagDims] = useState(false);
    const [topicInput, setTopicInput] = useState("");
    const [topics, setTopics] = useState<string[]>([]);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const jsonFileRef = useRef<HTMLInputElement>(null);

    const localCanvasProjects = useMemo(() => {
        if (!open) return [];
        return useCanvasStore.getState?.()?.projects ?? [];
    }, [open]);

    const selectedProject = useMemo(
        () => localCanvasProjects.find((p) => p.id === selectedProjectId) ?? null,
        [localCanvasProjects, selectedProjectId],
    );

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
        setSeriesTitle(undefined);
        setCoverImageUrl("");
        setBeforeImageUrl("");
        setWorkflowJsonText("");
        setSelectedProjectId(undefined);
        setTemplateRequiredNodes("");
        setTemplateRequiredModels("");
        setPollOptions(["选项一", "选项二"]);
        setSelectedTags({});
        setTopics([]);
        setSubmitError(null);
    };

    const handleSubmit = () => {
        if (!title.trim() || !summary.trim()) return;
        setSubmitError(null);
        try {
            const templatePayload =
                mode === "template" && selectedProject
                    ? {
                          title: `模板：${selectedProject.title}`,
                          nodes: selectedProject.nodes,
                          connections: selectedProject.connections,
                          requiredNodes: templateRequiredNodes
                              .split(/[,，]/)
                              .map((s) => s.trim())
                              .filter(Boolean),
                          requiredModels: templateRequiredModels
                              .split(/[,，]/)
                              .map((s) => s.trim())
                              .filter(Boolean),
                      }
                    : undefined;

            onPublish({
                board,
                kind: mode === "qa_poll" ? qaOrPollKind : MODE_DEFAULTS[mode].kind,
                title,
                summary,
                markdown: mode === "article" ? markdown || `## ${title}\n\n${summary}` : undefined,
                coverImageUrl: coverImageUrl.trim() || undefined,
                beforeImageUrl: beforeImageUrl.trim() || undefined,
                afterImageUrl: beforeImageUrl.trim() && coverImageUrl.trim() ? coverImageUrl.trim() : undefined,
                seriesTitle: mode === "article" ? seriesTitle : undefined,
                tags: selectedTags,
                topics,
                workflowJsonText: mode === "asset" ? workflowJsonText.trim() || undefined : undefined,
                workflowCategory,
                minVram,
                templatePayload,
                pollOptionLabels: mode === "qa_poll" && qaOrPollKind === "poll" ? pollOptions : undefined,
            });
            resetForm();
        } catch (err: unknown) {
            setSubmitError(err instanceof Error ? err.message : String(err));
        }
    };

    const visibleDims = showAllTagDims ? TAG_DIMENSIONS : TAG_DIMENSIONS.slice(0, 3);

    return (
        <Modal
            title="发布社区内容"
            open={open}
            onCancel={onClose}
            width={780}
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
                        { label: "作品 / 工作流", value: "asset" },
                        { label: "画布模板导出", value: "template" },
                        { label: "AI & 大模型长文", value: "article" },
                        { label: "问答 / 社区投票", value: "qa_poll" },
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
                        {mode === "qa_poll" && qaOrPollKind === "qa"
                            ? "问题描述与环境说明（显卡/报错日志）"
                            : "内容简介 / 核心要点"}
                    </div>
                    <Input.TextArea
                        rows={2}
                        value={summary}
                        onChange={(e) => setSummary(e.target.value)}
                        placeholder="简要概括核心亮点、适用硬件或遇到的问题..."
                    />
                </div>

                {(mode === "asset" || mode === "template") && (
                    <div className="grid gap-3 rounded-lg border border-stone-200 p-3 sm:grid-cols-2 dark:border-stone-800">
                        <ImageSourceField
                            label="作品封面图（URL 或本地上传）"
                            uploadLabel="上传图片"
                            value={coverImageUrl}
                            placeholder="https://... 或点击上方上传"
                            onChange={setCoverImageUrl}
                        />
                        {mode === "asset" && (
                            <ImageSourceField
                                label="Before 原图（可选，生成对比效果）"
                                uploadLabel="上传原图"
                                value={beforeImageUrl}
                                placeholder="上传后悬停卡片可切换 Before/After"
                                onChange={setBeforeImageUrl}
                            />
                        )}
                    </div>
                )}

                {mode === "template" && (
                    <div className="space-y-2.5 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                        <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                            从我的本地画布项目导出模板
                        </div>
                        <Select
                            allowClear
                            className="w-full"
                            placeholder={
                                localCanvasProjects.length > 0
                                    ? "选择一个本地画布项目，自动打包节点与连线"
                                    : "当前本地暂无画布项目（可先在画布创建项目）"
                            }
                            value={selectedProjectId}
                            onChange={(v) => setSelectedProjectId(v)}
                            options={localCanvasProjects.map((p) => ({
                                label: `${p.title}（${p.nodes.length} 节点 / ${p.connections.length} 连线）`,
                                value: p.id,
                            }))}
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                            <Input
                                size="small"
                                value={templateRequiredNodes}
                                onChange={(e) => setTemplateRequiredNodes(e.target.value)}
                                placeholder="依赖 ComfyUI 插件（逗号分隔，可选）"
                            />
                            <Input
                                size="small"
                                value={templateRequiredModels}
                                onChange={(e) => setTemplateRequiredModels(e.target.value)}
                                placeholder="依赖模型权重（逗号分隔，可选）"
                            />
                        </div>
                    </div>
                )}

                {mode === "article" && (
                    <div className="space-y-3">
                        <div>
                            <div className="mb-1 text-xs font-medium text-stone-500">归属知识专栏（可选）</div>
                            <Select
                                allowClear
                                className="w-full"
                                value={seriesTitle}
                                onChange={(v) => setSeriesTitle(v)}
                                placeholder="加入已有知识专栏合集"
                                options={SERIES_COLLECTIONS.map((s) => ({ label: s.title, value: s.title }))}
                            />
                        </div>
                        <div>
                            <div className="mb-1 text-xs font-medium text-stone-500">
                                Markdown 正文（支持标题大纲与代码块）
                            </div>
                            <Input.TextArea
                                rows={5}
                                value={markdown}
                                onChange={(e) => setMarkdown(e.target.value)}
                                placeholder={"## 1. 背景与原理\n\n写下你的大模型知识笔记或实战步骤..."}
                            />
                        </div>
                    </div>
                )}

                {mode === "asset" && (
                    <div className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                                附带标准 ComfyUI 工作流 JSON（可选，需包含 _meta.title 槽位）
                            </span>
                            <div className="flex items-center gap-2">
                                <Button
                                    size="small"
                                    icon={<FileUp className="size-3.5" />}
                                    onClick={() => jsonFileRef.current?.click()}
                                >
                                    导入 JSON
                                </Button>
                                <input
                                    ref={jsonFileRef}
                                    type="file"
                                    accept=".json,application/json"
                                    className="hidden"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            setWorkflowJsonText(await file.text());
                                            setSubmitError(null);
                                        }
                                        e.target.value = "";
                                    }}
                                />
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

                {mode === "qa_poll" && (
                    <div className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                        <Segmented
                            size="small"
                            value={qaOrPollKind}
                            onChange={(val) => setQaOrPollKind(val as "qa" | "poll")}
                            options={[
                                { label: "报错求助 / 问答", value: "qa" },
                                { label: "发起社区投票", value: "poll" },
                            ]}
                        />
                        {qaOrPollKind === "poll" && (
                            <div className="space-y-2">
                                <div className="text-xs font-medium text-stone-500">投票选项（至少 2 项）</div>
                                {pollOptions.map((opt, idx) => (
                                    <div key={idx} className="flex items-center gap-2">
                                        <Input
                                            size="small"
                                            value={opt}
                                            onChange={(e) =>
                                                setPollOptions((prev) =>
                                                    prev.map((item, i) => (i === idx ? e.target.value : item)),
                                                )
                                            }
                                            placeholder={`选项 ${idx + 1}`}
                                        />
                                        {pollOptions.length > 2 && (
                                            <Button
                                                size="small"
                                                type="text"
                                                danger
                                                icon={<Trash2 className="size-3.5" />}
                                                onClick={() =>
                                                    setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                                                }
                                            />
                                        )}
                                    </div>
                                ))}
                                <Button
                                    size="small"
                                    icon={<Plus className="size-3.5" />}
                                    onClick={() => setPollOptions((prev) => [...prev, ""])}
                                >
                                    添加投票选项
                                </Button>
                            </div>
                        )}
                    </div>
                )}

                <div className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                            多维结构化标签（全部 6 维）
                        </span>
                        <button
                            type="button"
                            onClick={() => setShowAllTagDims((v) => !v)}
                            className="cursor-pointer text-xs text-blue-600 hover:underline"
                        >
                            {showAllTagDims ? "收起部分维度" : "展开全部 6 个维度"}
                        </button>
                    </div>
                    <div className="space-y-2">
                        {visibleDims.map((dim) => (
                            <div key={dim.key} className="flex flex-wrap items-center gap-1.5">
                                <span className="w-24 shrink-0 text-[11px] text-stone-400">{dim.label}</span>
                                {dim.tags.map((tag) => {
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
