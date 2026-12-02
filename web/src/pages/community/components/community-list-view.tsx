import { Button, Empty, Tag } from "antd";
import type { ReactNode } from "react";
import {
    Bookmark,
    Columns2,
    Download,
    GitFork,
    Heart,
    LayoutGrid,
    Link2,
    MessageCircle,
    Pin,
    Timer,
} from "lucide-react";

import { COMMUNITY_BOARDS } from "../community-repository";
import type { CommunityPost, CommunityPostKind } from "../community-types";
import type { CommunityState } from "../use-community-state";

const KIND_LABELS: Record<CommunityPostKind, string> = {
    showcase: "作品展示",
    workflow: "工作流",
    template: "画布模板",
    article: "知识文章",
    plugin: "插件资产",
    qa: "问答求助",
    poll: "社区投票",
};

const NODE_TYPE_LABELS: Record<string, string> = {
    text: "文本",
    image: "图片",
    video: "视频",
    audio: "音频",
    config: "配置",
    plugin: "插件",
};

function boardShortLabel(board: CommunityPost["board"]): string {
    return COMMUNITY_BOARDS.find((b) => b.id === board)?.shortLabel ?? board;
}

function flattenTags(post: CommunityPost): string[] {
    const result: string[] = [];
    for (const list of Object.values(post.tags)) {
        if (list) result.push(...list);
    }
    return result;
}

function Stat({ icon, value }: { icon: ReactNode; value: number }) {
    return (
        <span className="inline-flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
            {icon}
            {value}
        </span>
    );
}

export function CommunityListView({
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
            <div data-testid="community-list-view" className="py-16">
                <Empty description="暂无符合条件的内容" />
            </div>
        );
    }

    return (
        <div data-testid="community-list-view" className="flex flex-col gap-3">
            {posts.map((post) => (
                <article
                    key={post.id}
                    onClick={() => onOpenPost(post.id)}
                    className="cursor-pointer rounded-lg border border-stone-200 bg-white p-4 transition-colors hover:border-stone-300 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:hover:border-stone-600 dark:hover:bg-stone-800/60"
                >
                    {/* 顶部徽章行 */}
                    <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                        {post.pinned && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                                <Pin size={11} />
                                置顶
                            </span>
                        )}
                        <span className="font-medium text-stone-600 dark:text-stone-300">
                            {boardShortLabel(post.board)}
                        </span>
                        <span className="text-stone-300 dark:text-stone-600">·</span>
                        <span>{KIND_LABELS[post.kind]}</span>
                        {post.series && (
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                                专栏: {post.series.title}（{post.series.part}）
                            </span>
                        )}
                        {post.qaStatus && (
                            <Tag color={post.qaStatus === "solved" ? "green" : "orange"} className="!mr-0">
                                {post.qaStatus === "solved" ? "已解决" : "待解答"}
                            </Tag>
                        )}
                        {post.readingMinutes != null && (
                            <span className="inline-flex items-center gap-1">
                                <Timer size={11} />
                                {post.readingMinutes} 分钟
                            </span>
                        )}
                        <span className="ml-auto shrink-0">{post.createdAt}</span>
                    </div>

                    {/* 标题 + 摘要 */}
                    <h3 className="text-base font-semibold text-stone-800 dark:text-stone-100">{post.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-stone-500 dark:text-stone-400">{post.summary}</p>

                    {/* 工作流资产条 */}
                    {post.workflowAsset && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-stone-100 px-3 py-2 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                            <Download size={13} />
                            <span>显存 {post.workflowAsset.minVram}</span>
                            {post.workflowAsset.quant && <span>· {post.workflowAsset.quant}</span>}
                            <span>· 已验证跑通 {post.workflowAsset.verifiedRuns} 次</span>
                            <Button
                                size="small"
                                type={state.installedIds.has(post.id) ? "default" : "primary"}
                                className="!ml-auto"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    state.installWorkflow(post.id);
                                }}
                            >
                                {state.installedIds.has(post.id) ? "已安装" : "一键安装"}
                            </Button>
                        </div>
                    )}

                    {/* 画布模板预览条 */}
                    {post.templatePayload && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-stone-100 px-3 py-2 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                            <LayoutGrid size={13} />
                            <span className="inline-flex flex-wrap items-center gap-1">
                                {(post.templateNodes ?? []).slice(0, 6)
                                    .map((node, i) => (
                                        <span key={i} className="inline-flex items-center gap-1">
                                            {i > 0 && <Link2 size={10} className="text-stone-400" />}
                                            <span className="rounded bg-white px-1.5 py-0.5 dark:bg-stone-900">
                                                {node.label || NODE_TYPE_LABELS[node.type] || node.type}
                                            </span>
                                        </span>
                                    ))}
                            </span>
                            <Button
                                size="small"
                                className="!ml-auto"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    state.cloneTemplate(post.id);
                                }}
                            >
                                一键复刻画布
                            </Button>
                        </div>
                    )}

                    {/* 投票选项概览 */}
                    {post.pollOptions && post.pollOptions.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                            <Columns2 size={13} />
                            {post.pollOptions.map((opt) => (
                                <span key={opt.id} className="rounded bg-stone-100 px-2 py-0.5 dark:bg-stone-800">
                                    {opt.label}（{opt.votes} 票）
                                </span>
                            ))}
                        </div>
                    )}

                    {/* 底部作者 / 标签 / 话题 / 数据 */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                        <span className="font-medium text-stone-600 dark:text-stone-300">
                            {post.author.name}
                            {post.author.badge && (
                                <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                                    {post.author.badge}
                                </span>
                            )}
                        </span>
                        {flattenTags(post).slice(0, 4).map((tag) => (
                            <span
                                key={tag}
                                className="cursor-pointer hover:text-stone-800 hover:underline dark:hover:text-stone-200"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    state.toggleTag(tag);
                                }}
                            >
                                {tag}
                            </span>
                        ))}
                        {post.topics.map((topic) => (
                            <span key={topic} className="text-sky-600 dark:text-sky-400">
                                #{topic}
                            </span>
                        ))}
                        <span className="ml-auto flex items-center gap-3">
                            <Stat icon={<Heart size={12} />} value={post.likes} />
                            <Stat icon={<Bookmark size={12} />} value={post.bookmarks} />
                            <Stat icon={<MessageCircle size={12} />} value={post.comments.length} />
                            <Stat icon={<GitFork size={12} />} value={post.forks} />
                        </span>
                    </div>
                </article>
            ))}
        </div>
    );
}
