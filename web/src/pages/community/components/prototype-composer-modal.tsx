import { useState } from "react";
import { Button, Input, Modal, Segmented, Select, Tag } from "antd";

import {
    COMMUNITY_BOARDS,
    TAG_DIMENSIONS,
    type CommunityBoardId,
    type CommunityPostKind,
    type TagDimensionKey,
} from "../prototype-data";
import type { NewPostDraft } from "../use-community-prototype";

interface PrototypeComposerModalProps {
    open: boolean;
    onClose: () => void;
    onPublish: (draft: NewPostDraft) => void;
}

type ComposerMode = "asset" | "article" | "qa";

const MODE_DEFAULT_BOARD: Record<ComposerMode, { board: CommunityBoardId; kind: CommunityPostKind }> = {
    asset: { board: "square", kind: "showcase" },
    article: { board: "knowledge", kind: "article" },
    qa: { board: "qa", kind: "qa" },
};

export function PrototypeComposerModal({ open, onClose, onPublish }: PrototypeComposerModalProps) {
    const [mode, setMode] = useState<ComposerMode>("asset");
    const [board, setBoard] = useState<CommunityBoardId>("square");
    const [title, setTitle] = useState("");
    const [summary, setSummary] = useState("");
    const [markdown, setMarkdown] = useState("");
    const [selectedTags, setSelectedTags] = useState<Partial<Record<TagDimensionKey, string[]>>>({});
    const [topicInput, setTopicInput] = useState("");
    const [topics, setTopics] = useState<string[]>([]);

    const handleModeChange = (nextMode: ComposerMode) => {
        setMode(nextMode);
        setBoard(MODE_DEFAULT_BOARD[nextMode].board);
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

    const handleSubmit = () => {
        if (!title.trim() || !summary.trim()) return;
        onPublish({
            board,
            kind: MODE_DEFAULT_BOARD[mode].kind,
            title,
            summary,
            markdown: mode === "article" ? markdown || `## ${title}\n\n${summary}` : undefined,
            tags: selectedTags,
            topics,
        });
        setTitle("");
        setSummary("");
        setMarkdown("");
        setSelectedTags({});
        setTopics([]);
    };

    return (
        <Modal
            title="发布社区内容（原型演示）"
            open={open}
            onCancel={onClose}
            width={720}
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
                    立即发布到原型列表
                </Button>,
            ]}
        >
            <div className="space-y-4 pt-2">
                <Segmented
                    block
                    value={mode}
                    onChange={(val) => handleModeChange(val as ComposerMode)}
                    options={[
                        { label: "作品 / 画布 / 工作流分享", value: "asset" },
                        { label: "AI & 大模型知识长文", value: "article" },
                        { label: "问答 / 报错急救", value: "qa" },
                    ]}
                />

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
                            placeholder="例如：用本地 Qwen3 + MCP 自动搭建 10 节点分镜画布"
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
                                            className={`rounded px-2 py-0.5 text-[11px] transition cursor-pointer ${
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
