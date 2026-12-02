import { useMemo, useRef, useState } from "react";
import { App, Button, Checkbox, Drawer, Input, Progress, Tag } from "antd";
import copy from "copy-to-clipboard";
import {
    Bookmark,
    Check,
    CheckCircle2,
    Cpu,
    FolderPlus,
    Heart,
    ImagePlus,
    Layers,
    MessageSquare,
    Share2,
    Sparkles,
} from "lucide-react";
import { Streamdown } from "streamdown";

import { COMMUNITY_BOARDS } from "../community-repository";
import type { CommunityPost } from "../community-types";
import type { CommunityState } from "../use-community-state";

interface CommunityPostDrawerProps {
    post: CommunityPost | null;
    state: CommunityState;
    onClose: () => void;
}

function readImageDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("读取图片失败"));
        reader.readAsDataURL(file);
    });
}

export function CommunityPostDrawer({ post, state, onClose }: CommunityPostDrawerProps) {
    const { message } = App.useApp();
    const [commentText, setCommentText] = useState("");
    const [withShowcase, setWithShowcase] = useState(false);
    const [showcaseUrl, setShowcaseUrl] = useState("");
    const [showcaseCaption, setShowcaseCaption] = useState("");
    const [showcaseParams, setShowcaseParams] = useState("");
    const [showBefore, setShowBefore] = useState(false);
    const markdownRef = useRef<HTMLDivElement>(null);
    const showcaseFileRef = useRef<HTMLInputElement>(null);

    const boardMeta = useMemo(
        () => (post ? COMMUNITY_BOARDS.find((b) => b.id === post.board) : undefined),
        [post],
    );

    const headings = useMemo(() => {
        if (!post?.markdown) return [];
        return post.markdown
            .split("\n")
            .filter((line) => /^#{2,3}\s+/.test(line))
            .map((line) => ({
                level: line.startsWith("###") ? 3 : 2,
                text: line.replace(/^#{2,3}\s+/, "").trim(),
            }));
    }, [post?.markdown]);

    const totalVotes = useMemo(
        () => (post?.pollOptions ?? []).reduce((sum, opt) => sum + opt.votes, 0),
        [post?.pollOptions],
    );

    if (!post) {
        return <Drawer open={false} onClose={onClose} />;
    }

    const liked = state.likedIds.has(post.id);
    const bookmarked = state.bookmarkedIds.has(post.id);
    const verified = state.verifiedIds.has(post.id);
    const installed = state.installedIds.has(post.id);
    const votedOpt = state.votedOptionByPost[post.id];
    const allDimTags = Object.values(post.tags).flat().filter(Boolean) as string[];

    const scrollToHeading = (headingText: string) => {
        const root = markdownRef.current;
        if (!root) return;
        const nodes = Array.from(root.querySelectorAll("h2, h3"));
        const match = nodes.find((el) => el.textContent?.trim() === headingText);
        match?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    };

    const handleShare = () => {
        copy(`${post.title}\n${post.summary}`);
        message.success("已复制帖子分享摘要到剪贴板");
    };

    const handleSubmitComment = () => {
        if (!commentText.trim()) return;
        state.addComment(
            post.id,
            commentText,
            withShowcase
                ? {
                      imageUrl: showcaseUrl,
                      caption: showcaseCaption,
                      paramsSummary: showcaseParams,
                  }
                : undefined,
        );
        setCommentText("");
        setWithShowcase(false);
        setShowcaseUrl("");
        setShowcaseCaption("");
        setShowcaseParams("");
    };

    return (
        <Drawer
            open
            onClose={onClose}
            size={920}
            title={boardMeta ? `${boardMeta.shortLabel} · 内容详情` : "内容详情"}
            destroyOnHidden
        >
            <div className="space-y-5">
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {boardMeta && <Tag color="blue">{boardMeta.shortLabel}</Tag>}
                        {post.series && (
                            <Tag color="purple">
                                专栏：{post.series.title} · {post.series.part}
                            </Tag>
                        )}
                        {post.qaStatus && (
                            <Tag color={post.qaStatus === "solved" ? "green" : "orange"}>
                                {post.qaStatus === "solved" ? "已解决" : "待解答"}
                            </Tag>
                        )}
                        {post.readingMinutes && (
                            <span className="text-xs text-stone-400">预计阅读 {post.readingMinutes} 分钟</span>
                        )}
                    </div>

                    <h2 className="text-xl font-bold leading-snug text-stone-900 dark:text-stone-100">
                        {post.title}
                    </h2>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 pb-3 dark:border-stone-800">
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                state.setCreatorTarget(post.author.name);
                            }}
                            className="flex cursor-pointer items-center gap-2.5 text-left transition hover:opacity-80"
                        >
                            <div className="flex size-8 items-center justify-center rounded-full bg-stone-900 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-900">
                                {post.author.avatarText}
                            </div>
                            <div>
                                <div className="flex items-center gap-1.5 text-xs font-medium text-stone-900 dark:text-stone-100">
                                    <span>{post.author.name}</span>
                                    {post.author.badge && (
                                        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                                            {post.author.badge}
                                        </span>
                                    )}
                                </div>
                                <div className="text-[11px] text-stone-400">{post.createdAt} · 点击查看主页</div>
                            </div>
                        </button>

                        <div className="flex items-center gap-2">
                            <Button
                                size="small"
                                type={liked ? "primary" : "default"}
                                icon={<Heart className="size-3.5" />}
                                onClick={() => state.toggleLike(post.id)}
                            >
                                {post.likes}
                            </Button>
                            <Button
                                size="small"
                                type={bookmarked ? "primary" : "default"}
                                icon={<Bookmark className="size-3.5" />}
                                onClick={() => state.toggleBookmark(post.id)}
                            >
                                {post.bookmarks}
                            </Button>
                            <Button size="small" icon={<Share2 className="size-3.5" />} onClick={handleShare}>
                                分享
                            </Button>
                        </div>
                    </div>
                </div>

                {post.beforeImageUrl && post.afterImageUrl ? (
                    <div className="overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800">
                        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-3 py-2 text-xs dark:border-stone-800 dark:bg-stone-900">
                            <span className="font-medium">
                                效果对比视图：{showBefore ? "原图 (Before)" : "画布生成图 (After)"}
                            </span>
                            <Button size="small" onClick={() => setShowBefore((v) => !v)}>
                                切换为{showBefore ? "生成结果" : "原图"}
                            </Button>
                        </div>
                        <img
                            src={showBefore ? post.beforeImageUrl : post.afterImageUrl}
                            alt={post.title}
                            className="max-h-80 w-full object-cover"
                        />
                    </div>
                ) : (
                    post.coverImageUrl && (
                        <img
                            src={post.coverImageUrl}
                            alt={post.title}
                            className="max-h-72 w-full rounded-xl border border-stone-200 object-cover dark:border-stone-800"
                        />
                    )
                )}

                <p className="rounded-lg bg-stone-50 p-3 text-xs leading-relaxed text-stone-600 dark:bg-stone-900/80 dark:text-stone-300">
                    {post.summary}
                </p>

                {post.workflowAsset && (
                    <div className="space-y-3 rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-stone-100">
                                <Cpu className="size-4 text-blue-600 dark:text-blue-400" />
                                <span>ComfyUI 运行环境与槽位规格</span>
                            </div>
                            <span className="text-[11px] text-stone-500">
                                最低显存 {post.workflowAsset.minVram}
                                {post.workflowAsset.quant ? ` · ${post.workflowAsset.quant}` : ""}
                            </span>
                        </div>

                        <div className="grid gap-2 text-xs sm:grid-cols-2">
                            <div>
                                <div className="mb-1 text-[11px] text-stone-400">必需插件 / 节点</div>
                                <div className="flex flex-wrap gap-1">
                                    {post.workflowAsset.requiredNodes.map((node) => (
                                        <Tag key={node} className="m-0 text-[11px]">
                                            {node}
                                        </Tag>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <div className="mb-1 text-[11px] text-stone-400">依赖模型权重</div>
                                <div className="flex flex-wrap gap-1">
                                    {post.workflowAsset.requiredModels.map((model) => (
                                        <Tag key={model} color="geekblue" className="m-0 text-[11px]">
                                            {model}
                                        </Tag>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div>
                            <div className="mb-1 text-[11px] text-stone-400">画布标准槽位 (_meta.title)</div>
                            <div className="flex flex-wrap gap-1">
                                {post.workflowAsset.slots.map((slot) => (
                                    <code
                                        key={slot}
                                        className="rounded bg-white/80 px-1.5 py-0.5 text-[11px] text-stone-700 dark:bg-stone-900 dark:text-stone-300"
                                    >
                                        {slot}
                                    </code>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Button
                                type={installed ? "default" : "primary"}
                                size="small"
                                icon={installed ? <Check className="size-3.5" /> : <FolderPlus className="size-3.5" />}
                                onClick={() => state.installWorkflow(post.id)}
                            >
                                {installed ? "已安装至画布" : "一键安装到画布"}
                            </Button>
                            <Button
                                size="small"
                                type={verified ? "primary" : "default"}
                                icon={<CheckCircle2 className="size-3.5" />}
                                onClick={() => state.markVerifiedRun(post.id)}
                            >
                                已跑通 ({post.workflowAsset.verifiedRuns})
                            </Button>
                        </div>
                    </div>
                )}

                {post.templateNodes && post.templateNodes.length > 0 && (
                    <div className="space-y-3 rounded-xl border border-stone-200 p-4 dark:border-stone-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200">
                                <Layers className="size-4" />
                                画布节点拓扑流 ({post.templateNodes.length} 个节点)
                            </span>
                            {post.templatePayload && (
                                <Button
                                    size="small"
                                    type="primary"
                                    onClick={() => {
                                        onClose();
                                        state.cloneTemplate(post.id);
                                    }}
                                >
                                    一键复刻整套画布
                                </Button>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {post.templateNodes.map((n, idx) => (
                                <div key={`${n.label}-${idx}`} className="flex items-center gap-1.5">
                                    <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-medium dark:border-stone-700 dark:bg-stone-900">
                                        {n.label}
                                    </span>
                                    {idx < post.templateNodes!.length - 1 && (
                                        <span className="text-xs text-stone-400">→</span>
                                    )}
                                </div>
                            ))}
                        </div>
                        {post.templatePayload && (
                            <div className="text-[11px] text-stone-500">
                                依赖插件：{post.templatePayload.requiredNodes.join("、") || "无"} · 模型：
                                {post.templatePayload.requiredModels.join("、") || "按节点配置"}
                            </div>
                        )}
                    </div>
                )}

                {post.pollOptions && post.pollOptions.length > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-stone-200 p-4 dark:border-stone-800">
                        <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="flex items-center gap-1.5">
                                <Sparkles className="size-4 text-amber-500" />
                                社区投票（共 {totalVotes} 票）
                            </span>
                            {votedOpt && <span className="text-[11px] text-emerald-600">已投票</span>}
                        </div>
                        <div className="space-y-2">
                            {post.pollOptions.map((opt) => {
                                const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                                const chosen = votedOpt === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => state.votePoll(post.id, opt.id)}
                                        className={`w-full cursor-pointer rounded-lg border p-2.5 text-left transition ${
                                            chosen
                                                ? "border-stone-900 bg-stone-50 dark:border-stone-200 dark:bg-stone-800/80"
                                                : "border-stone-200 hover:border-stone-400 dark:border-stone-800 dark:hover:border-stone-600"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-xs font-medium">
                                            <span>{opt.label}</span>
                                            <span className="text-stone-500">
                                                {pct}% ({opt.votes})
                                            </span>
                                        </div>
                                        <Progress percent={pct} showInfo={false} size="small" className="mb-0 mt-1" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {post.markdown && (
                    <div className="space-y-3">
                        {headings.length > 0 && (
                            <div className="rounded-lg border border-stone-200/80 bg-stone-50/70 p-3 dark:border-stone-800 dark:bg-stone-900/50">
                                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                                    文章目录大纲（点击跳转）
                                </div>
                                <div className="flex flex-col items-start gap-1">
                                    {headings.map((h, i) => (
                                        <button
                                            key={`${h.text}-${i}`}
                                            type="button"
                                            onClick={() => scrollToHeading(h.text)}
                                            className={`cursor-pointer text-left text-xs text-stone-600 transition hover:text-stone-950 hover:underline dark:text-stone-300 dark:hover:text-white ${
                                                h.level === 3 ? "pl-3 text-stone-500" : "font-medium"
                                            }`}
                                        >
                                            {h.level === 3 ? "· " : ""}
                                            {h.text}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div
                            ref={markdownRef}
                            className="agent-streamdown rounded-xl border border-stone-200/70 p-4 text-sm leading-relaxed dark:border-stone-800"
                        >
                            <Streamdown>{post.markdown}</Streamdown>
                        </div>
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                    {allDimTags.map((tag) => (
                        <button
                            key={tag}
                            type="button"
                            onClick={() => state.toggleTag(tag)}
                            className="cursor-pointer rounded-md bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600 transition hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
                        >
                            {tag}
                        </button>
                    ))}
                    {post.topics.map((topic) => (
                        <button
                            key={topic}
                            type="button"
                            onClick={() => state.toggleTopic(topic)}
                            className="cursor-pointer rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-600 transition hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                        >
                            #{topic}
                        </button>
                    ))}
                </div>

                <div className="space-y-3 border-t border-stone-200 pt-4 dark:border-stone-800">
                    <div className="flex items-center gap-2 text-xs font-semibold text-stone-800 dark:text-stone-200">
                        <MessageSquare className="size-4" />
                        <span>交流讨论 & 交作业 ({post.comments.length})</span>
                    </div>

                    <div className="space-y-2.5">
                        {post.comments.map((c) => (
                            <div
                                key={c.id}
                                className={`rounded-xl border p-3 text-xs ${
                                    c.isAcceptedAnswer
                                        ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20"
                                        : "border-stone-200/80 bg-stone-50/40 dark:border-stone-800 dark:bg-stone-900/40"
                                }`}
                            >
                                <div className="mb-1 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 font-medium text-stone-900 dark:text-stone-100">
                                        <span>{c.author}</span>
                                        {c.authorRole && <Tag className="m-0 text-[10px]">{c.authorRole}</Tag>}
                                        {c.isAcceptedAnswer && (
                                            <Tag color="green" className="m-0 text-[10px]">
                                                最佳答案
                                            </Tag>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {post.kind === "qa" && !c.isAcceptedAnswer && (
                                            <Button
                                                size="small"
                                                type="link"
                                                className="!h-auto !p-0 !text-[11px]"
                                                onClick={() => state.acceptAnswer(post.id, c.id)}
                                            >
                                                采纳为最佳答案
                                            </Button>
                                        )}
                                        <span className="text-[11px] text-stone-400">{c.createdAt}</span>
                                    </div>
                                </div>
                                <p className="whitespace-pre-line leading-relaxed text-stone-700 dark:text-stone-300">
                                    {c.content}
                                </p>
                                {c.showcaseAttachment && (
                                    <div className="mt-2.5 flex flex-col gap-2 rounded-lg border border-stone-200 bg-white p-2 sm:flex-row dark:border-stone-700 dark:bg-stone-900">
                                        <img
                                            src={c.showcaseAttachment.imageUrl}
                                            alt={c.showcaseAttachment.caption}
                                            className="h-20 w-28 shrink-0 rounded object-cover"
                                        />
                                        <div className="space-y-1">
                                            <div className="font-medium text-stone-800 dark:text-stone-200">
                                                {c.showcaseAttachment.caption}
                                            </div>
                                            {c.showcaseAttachment.paramsSummary && (
                                                <div className="text-[11px] text-stone-400">
                                                    参数：{c.showcaseAttachment.paramsSummary}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-800">
                        <Input.TextArea
                            rows={2}
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="写下你的技术探讨、报错补充，或附带复现返图交作业..."
                        />
                        {withShowcase && (
                            <div className="grid gap-2 rounded-lg bg-stone-50 p-2.5 sm:grid-cols-3 dark:bg-stone-900/70">
                                <div className="flex items-center gap-1.5">
                                    <Input
                                        size="small"
                                        value={showcaseUrl}
                                        onChange={(e) => setShowcaseUrl(e.target.value)}
                                        placeholder="返图 URL 或右侧上传"
                                    />
                                    <Button
                                        size="small"
                                        icon={<ImagePlus className="size-3.5" />}
                                        onClick={() => showcaseFileRef.current?.click()}
                                    />
                                    <input
                                        ref={showcaseFileRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (file) setShowcaseUrl(await readImageDataUrl(file));
                                            e.target.value = "";
                                        }}
                                    />
                                </div>
                                <Input
                                    size="small"
                                    value={showcaseCaption}
                                    onChange={(e) => setShowcaseCaption(e.target.value)}
                                    placeholder="返图说明（如：夜景赛博重绘）"
                                />
                                <Input
                                    size="small"
                                    value={showcaseParams}
                                    onChange={(e) => setShowcaseParams(e.target.value)}
                                    placeholder="复现参数（如：6步 · 1344×768）"
                                />
                            </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Checkbox checked={withShowcase} onChange={(e) => setWithShowcase(e.target.checked)}>
                                <span className="inline-flex items-center gap-1 text-xs text-stone-600 dark:text-stone-300">
                                    <ImagePlus className="size-3.5" />
                                    附带返图交作业
                                </span>
                            </Checkbox>
                            <Button
                                type="primary"
                                size="small"
                                disabled={!commentText.trim()}
                                onClick={handleSubmitComment}
                            >
                                发送回复
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </Drawer>
    );
}
