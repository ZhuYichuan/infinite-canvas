import type { ReactNode } from "react";
import { Drawer, Empty, Tabs, Tag } from "antd";
import { Bookmark, CheckCircle2, Heart, Sparkles, User } from "lucide-react";

import type { CommunityPost } from "../community-types";
import type { CommunityState } from "../use-community-state";

const SELF_NAME = "当前社区成员";

function PostRow({ post, onSelect }: { post: CommunityPost; onSelect: (postId: string) => void }) {
    return (
        <button
            type="button"
            className="w-full text-left rounded-lg border border-black/10 dark:border-white/10 p-3 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            onClick={() => onSelect(post.id)}
        >
            <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-xs font-medium shrink-0">
                    {post.author.avatarText}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-stone-900 dark:text-stone-100 line-clamp-1">{post.title}</div>
                    <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2">{post.summary}</div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-stone-500 dark:text-stone-400">
                        <span className="inline-flex items-center gap-1">
                            <Heart size={12} /> {post.likes}
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <Bookmark size={12} /> {post.bookmarks}
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <Sparkles size={12} /> {post.forks}
                        </span>
                        {post.tags.format?.[0] ? <Tag className="!mr-0">{post.tags.format[0]}</Tag> : null}
                    </div>
                </div>
            </div>
        </button>
    );
}

function PostList({ posts, onSelect }: { posts: CommunityPost[]; onSelect: (postId: string) => void }) {
    if (posts.length === 0) {
        return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无内容" />;
    }
    return (
        <div className="flex flex-col gap-2">
            {posts.map((post) => (
                <PostRow key={post.id} post={post} onSelect={onSelect} />
            ))}
        </div>
    );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
    return (
        <div className="rounded-lg border border-black/10 dark:border-white/10 p-3 flex flex-col items-center gap-1">
            <div className="text-stone-500 dark:text-stone-400">{icon}</div>
            <div className="text-lg font-semibold text-stone-900 dark:text-stone-100">{value}</div>
            <div className="text-xs text-stone-500 dark:text-stone-400">{label}</div>
        </div>
    );
}

export function CommunityCreatorDrawer({
    target,
    state,
    onClose,
    onSelectPost,
}: {
    target: string | null;
    state: CommunityState;
    onClose: () => void;
    onSelectPost: (postId: string) => void;
}) {
    const selectPost = (postId: string) => {
        onClose();
        onSelectPost(postId);
    };

    const renderMe = () => {
        const myPosts = state.posts.filter((p) => p.author.name === SELF_NAME);
        const bookmarkedPosts = state.posts.filter((p) => state.bookmarkedIds.has(p.id));
        const verifiedPosts = state.posts.filter((p) => state.verifiedIds.has(p.id));
        const totalLikes = myPosts.reduce((sum, p) => sum + p.likes, 0);

        return (
            <div className="flex flex-col gap-4">
                <div className="grid grid-cols-4 gap-2">
                    <StatCard label="我的发布数" value={myPosts.length} icon={<User size={16} />} />
                    <StatCard label="我的收藏数" value={bookmarkedPosts.length} icon={<Bookmark size={16} />} />
                    <StatCard label="已验证跑通数" value={verifiedPosts.length} icon={<CheckCircle2 size={16} />} />
                    <StatCard label="累计获赞" value={totalLikes} icon={<Heart size={16} />} />
                </div>
                <Tabs
                    items={[
                        {
                            key: "posts",
                            label: `我的发布 (${myPosts.length})`,
                            children: <PostList posts={myPosts} onSelect={selectPost} />,
                        },
                        {
                            key: "bookmarks",
                            label: `我的收藏 (${bookmarkedPosts.length})`,
                            children: <PostList posts={bookmarkedPosts} onSelect={selectPost} />,
                        },
                        {
                            key: "verified",
                            label: `已验证跑通 (${verifiedPosts.length})`,
                            children: <PostList posts={verifiedPosts} onSelect={selectPost} />,
                        },
                    ]}
                />
            </div>
        );
    };

    const renderAuthor = (name: string) => {
        const authorPosts = state.posts.filter((p) => p.author.name === name);
        const avatarText = authorPosts[0]?.author.avatarText ?? name.slice(0, 1);
        const badge = authorPosts[0]?.author.badge;
        const totalLikes = authorPosts.reduce((sum, p) => sum + p.likes, 0);
        const totalBookmarks = authorPosts.reduce((sum, p) => sum + p.bookmarks, 0);
        const totalForks = authorPosts.reduce((sum, p) => sum + p.forks, 0);

        return (
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-sm font-medium">
                        {avatarText}
                    </div>
                    <div>
                        <div className="text-base font-medium text-stone-900 dark:text-stone-100 flex items-center gap-2">
                            {name}
                            {badge ? <Tag className="!mr-0">{badge}</Tag> : null}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 mt-1">共 {authorPosts.length} 个发布</div>
                    </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                    <StatCard label="总获赞" value={totalLikes} icon={<Heart size={16} />} />
                    <StatCard label="总收藏" value={totalBookmarks} icon={<Bookmark size={16} />} />
                    <StatCard label="总复刻" value={totalForks} icon={<Sparkles size={16} />} />
                </div>
                <PostList posts={authorPosts} onSelect={selectPost} />
            </div>
        );
    };

    return (
        <Drawer
            open={target !== null}
            onClose={onClose}
            size={560}
            destroyOnHidden
            title={target === "me" ? "我的社区主页" : `${target} · 创作者主页`}
        >
            {target === "me" ? renderMe() : target !== null ? renderAuthor(target) : null}
        </Drawer>
    );
}
