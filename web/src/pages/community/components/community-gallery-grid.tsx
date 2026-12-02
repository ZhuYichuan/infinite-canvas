import { Button, Empty, Tag } from "antd";
import {
    BookOpen,
    Check,
    Cpu,
    Download,
    FileQuestion,
    Flame,
    GitFork,
    Heart,
    Images,
    Layers,
    MessageSquare,
    Sparkles,
    Timer,
} from "lucide-react";

import { COMMUNITY_BOARDS } from "../community-seed";
import type { CommunityPost, CommunityPostKind } from "../community-types";
import type { CommunityState } from "../use-community-state";

const KIND_META: Record<CommunityPostKind, { label: string; icon: typeof BookOpen }> = {
    showcase: { label: "作品展示", icon: Images },
    workflow: { label: "工作流", icon: Cpu },
    template: { label: "画布模板", icon: Layers },
    article: { label: "知识专栏", icon: BookOpen },
    plugin: { label: "插件资产", icon: Sparkles },
    qa: { label: "问答", icon: FileQuestion },
    poll: { label: "投票", icon: Flame },
};

const IMAGE_ASPECTS = ["aspect-[16/11]", "aspect-[4/5]", "aspect-[3/2]", "aspect-[5/6]"];

function articleTakeaways(post: CommunityPost): string[] {
    if (!post.markdown) return [];
    return post.markdown
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => /^(#{2,3}\s|\d+\.\s|[-*]\s)/.test(line))
        .map((line) =>
            line
                .replace(/^#{2,3}\s+/, "")
                .replace(/^\d+\.\s+/, "")
                .replace(/^[-*]\s+/, "")
                .replace(/[*`]/g, "")
                .replace(/[:：]\s*$/, ""),
        )
        .filter((line) => line.length > 2)
        .slice(0, 3);
}

function CardFooter({ post, state }: { post: CommunityPost; state: CommunityState }) {
    return (
        <div className="mt-3 flex items-center justify-between border-t border-stone-200/70 pt-2.5 text-[11px] text-stone-500 dark:border-stone-800">
            <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                    <Heart className={`size-3.5 ${state.likedIds.has(post.id) ? "text-rose-500" : ""}`} />
                    {post.likes}
                </span>
                <span className="flex items-center gap-1">
                    <MessageSquare className="size-3.5" />
                    {post.comments.length}
                </span>
                {post.forks > 0 && (
                    <span className="flex items-center gap-1">
                        <GitFork className="size-3.5" />
                        {post.forks}
                    </span>
                )}
            </div>
            <span className="truncate">{post.author.name}</span>
        </div>
    );
}

function GalleryCard({
    post,
    index,
    state,
    onOpen,
}: {
    post: CommunityPost;
    index: number;
    state: CommunityState;
    onOpen: () => void;
}) {
    const kindMeta = KIND_META[post.kind];
    const KindIcon = kindMeta.icon;
    const boardLabel = COMMUNITY_BOARDS.find((b) => b.id === post.board)?.shortLabel ?? "";
    const isEditorial = post.kind === "article" || (post.kind === "plugin" && !post.coverImageUrl);
    const installed = state.installedIds.has(post.id);
    const topTags = (Object.values(post.tags).flat().filter(Boolean) as string[]).slice(0, 4);
    const templateNodes = post.templateNodes ?? [];

    return (
        <article
            onClick={() => onOpen()}
            className="group mb-4 cursor-pointer break-inside-avoid overflow-hidden rounded-xl border border-stone-200 bg-white transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-lg dark:border-stone-800 dark:bg-stone-900 dark:hover:border-stone-700"
        >
            {/* 视觉大图型卡片：作品 / 模板 / 带封面的工作流 */}
            {post.coverImageUrl && !isEditorial && (
                <div className={`relative overflow-hidden ${IMAGE_ASPECTS[index % IMAGE_ASPECTS.length]}`}>
                    <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                    {post.beforeImageUrl && (
                        <>
                            <img
                                src={post.beforeImageUrl}
                                alt="原图"
                                className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-300 group-hover:opacity-100"
                            />
                            <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                Before / After · 悬停看原图
                            </span>
                        </>
                    )}
                </div>
            )}

            {/* 编辑型排版封面：LLM / 知识长文 / 插件 */}
            {isEditorial && (
                <div
                    className={`relative bg-gradient-to-br ${post.coverGradient ?? "from-stone-500/15 via-stone-500/8 to-stone-500/12"} p-4`}
                >
                    <div className="mb-2 flex items-center justify-between">
                        {post.series ? (
                            <span className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-stone-700 dark:bg-stone-900/70 dark:text-stone-200">
                                {post.series.title} · {post.series.part}
                            </span>
                        ) : (
                            <span />
                        )}
                        {post.readingMinutes && (
                            <span className="flex items-center gap-1 text-[10px] text-stone-600 dark:text-stone-300">
                                <Timer className="size-3" />
                                {post.readingMinutes} 分钟
                            </span>
                        )}
                    </div>
                    <div className="space-y-1.5 pb-1">
                        {articleTakeaways(post).map((line, i) => (
                            <div
                                key={`${line}-${i}`}
                                className="flex gap-1.5 text-[11px] leading-relaxed text-stone-700 dark:text-stone-200"
                            >
                                <span className="text-stone-400">{i + 1}.</span>
                                <span className="line-clamp-2">{line}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 工作流：显存 / 量化 / 实测跑通徽章条 + 一键安装 */}
            {post.kind === "workflow" && (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-200/70 bg-stone-50/70 p-3 dark:border-stone-800 dark:bg-stone-950/40">
                    <span className="rounded bg-stone-900 px-2 py-0.5 text-[10px] font-medium text-white dark:bg-stone-100 dark:text-stone-900">
                        最低显存 {post.workflowAsset?.minVram ?? "-"}
                    </span>
                    {post.workflowAsset?.quant && (
                        <span className="rounded bg-stone-200 px-2 py-0.5 text-[10px] text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                            {post.workflowAsset.quant}
                        </span>
                    )}
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        实测跑通 {post.workflowAsset?.verifiedRuns ?? 0} 次
                    </span>
                    <Button
                        size="small"
                        type={installed ? "default" : "primary"}
                        className="ml-auto !text-[11px]"
                        icon={installed ? <Check className="size-3.5" /> : <Download className="size-3.5" />}
                        onClick={(e) => {
                            e.stopPropagation();
                            state.installWorkflow(post.id);
                        }}
                    >
                        {installed ? "已安装" : "一键安装"}
                    </Button>
                </div>
            )}

            {/* 画布模板：节点链路条 + 一键复刻画布 */}
            {templateNodes.length > 0 && (
                <div className="border-b border-stone-200/70 bg-stone-50/70 p-3 dark:border-stone-800 dark:bg-stone-950/40">
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        {templateNodes.slice(0, 4).map((n, i) => (
                            <span key={`${n.label}-${i}`} className="flex items-center gap-1">
                                <span className="rounded border border-stone-200 bg-white px-1.5 py-0.5 dark:border-stone-700 dark:bg-stone-900">
                                    {n.label}
                                </span>
                                {i < Math.min(templateNodes.length, 4) - 1 && <span className="text-stone-400">→</span>}
                            </span>
                        ))}
                        {templateNodes.length > 4 && <span className="text-stone-400">+{templateNodes.length - 4}</span>}
                    </div>
                    {post.templatePayload && (
                        <Button
                            size="small"
                            type="primary"
                            className="mt-2 !text-[11px]"
                            icon={<Layers className="size-3.5" />}
                            onClick={(e) => {
                                e.stopPropagation();
                                state.cloneTemplate(post.id);
                            }}
                        >
                            一键复刻画布
                        </Button>
                    )}
                </div>
            )}

            {/* 问答摘要条 */}
            {post.kind === "qa" && (
                <div className="flex items-center gap-2 border-b border-stone-200/70 bg-stone-50/70 p-3 text-[11px] dark:border-stone-800 dark:bg-stone-950/40">
                    <Tag color={post.qaStatus === "solved" ? "green" : "orange"} className="m-0 text-[10px]">
                        {post.qaStatus === "solved" ? "已解决" : "待解答"}
                    </Tag>
                    <span className="text-stone-500">{post.comments.length} 条回答</span>
                </div>
            )}

            {/* 投票预览条 */}
            {post.pollOptions && post.pollOptions.length > 0 && (
                <div className="space-y-1.5 border-b border-stone-200/70 bg-stone-50/70 p-3 dark:border-stone-800 dark:bg-stone-950/40">
                    {post.pollOptions.slice(0, 2).map((opt) => (
                        <div key={opt.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="line-clamp-1 text-stone-600 dark:text-stone-300">{opt.label}</span>
                            <span className="shrink-0 text-stone-400">{opt.votes} 票</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] text-stone-400">
                    <KindIcon className="size-3.5" />
                    <span>{kindMeta.label}</span>
                    <span>·</span>
                    <span>{boardLabel}</span>
                    {post.pinned && (
                        <Tag color="red" className="m-0 ml-auto text-[10px]">
                            置顶
                        </Tag>
                    )}
                </div>

                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-stone-900 dark:text-stone-100">
                    {post.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
                    {post.summary}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1">
                    {topTags.map((tag) => (
                        <span
                            key={tag}
                            className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500 dark:bg-stone-800 dark:text-stone-400"
                        >
                            {tag}
                        </span>
                    ))}
                    {post.topics.slice(0, 2).map((topic) => (
                        <span key={topic} className="text-[10px] font-medium text-blue-500">
                            #{topic}
                        </span>
                    ))}
                </div>

                <CardFooter post={post} state={state} />
            </div>
        </article>
    );
}

export function CommunityGalleryGrid({
    posts,
    state,
    onOpenPost,
}: {
    posts: CommunityPost[];
    state: CommunityState;
    onOpenPost: (postId: string) => void;
}) {
    if (posts.length === 0) {
        return (
            <div data-testid="community-gallery-view" className="py-24">
                <Empty description="当前筛选条件下没有内容，试试减少标签" />
            </div>
        );
    }

    return (
        <div data-testid="community-gallery-view" className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3 xl:columns-4">
            {posts.map((post, index) => (
                <GalleryCard key={post.id} post={post} index={index} state={state} onOpen={() => onOpenPost(post.id)} />
            ))}
        </div>
    );
}
