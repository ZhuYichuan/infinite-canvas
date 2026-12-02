import type { WorkflowCategory } from "@/stores/use-config-store";
import type { CanvasConnection, CanvasNodeData } from "@/types/canvas";

export type CommunityChannelId = "all" | "visual" | "llm" | "exchange";

export type CommunityBoardId =
    | "square"
    | "workflows"
    | "templates"
    | "knowledge"
    | "cross_plugins"
    | "qa_events";

export type CommunityPostKind =
    | "showcase"
    | "workflow"
    | "template"
    | "article"
    | "plugin"
    | "qa"
    | "poll";

export type TagDimensionKey =
    | "format"
    | "domain"
    | "stack"
    | "scene"
    | "hardware"
    | "intent";

export type CommunitySortMode = "hot" | "latest" | "forks" | "unsolved";

export interface CommunityChannelMeta {
    id: CommunityChannelId;
    label: string;
}

export interface CommunityBoardMeta {
    id: CommunityBoardId;
    label: string;
    shortLabel: string;
    channel: Exclude<CommunityChannelId, "all">;
    description: string;
    badge?: string;
    preferListLayout?: boolean;
}

export interface TagDimensionMeta {
    key: TagDimensionKey;
    label: string;
    tags: string[];
}

export interface ShowcaseAttachment {
    imageUrl: string;
    caption: string;
    paramsSummary?: string;
}

export interface CommunityComment {
    id: string;
    author: string;
    authorRole?: string;
    createdAt: string;
    content: string;
    isAcceptedAnswer?: boolean;
    showcaseAttachment?: ShowcaseAttachment;
}

export interface PollOption {
    id: string;
    label: string;
    votes: number;
}

export interface TemplatePayload {
    title: string;
    nodes: CanvasNodeData[];
    connections: CanvasConnection[];
    requiredNodes: string[];
    requiredModels: string[];
}

export interface CommunityPost {
    id: string;
    board: CommunityBoardId;
    kind: CommunityPostKind;
    title: string;
    summary: string;
    markdown?: string;
    author: {
        name: string;
        badge?: string;
        avatarText: string;
    };
    createdAt: string;
    coverGradient?: string;
    coverImageUrl?: string;
    beforeImageUrl?: string;
    afterImageUrl?: string;
    series?: {
        title: string;
        part: string;
    };
    readingMinutes?: number;
    tags: Partial<Record<TagDimensionKey, string[]>>;
    topics: string[];
    workflowAsset?: {
        category: WorkflowCategory;
        minVram: string;
        quant?: string;
        slots: string[];
        requiredNodes: string[];
        requiredModels: string[];
        verifiedRuns: number;
        workflowJson: Record<string, unknown>;
    };
    templateNodes?: Array<{ label: string; type: "text" | "image" | "video" | "audio" | "config" | "plugin" }>;
    templatePayload?: TemplatePayload;
    qaStatus?: "open" | "solved";
    pollOptions?: PollOption[];
    likes: number;
    bookmarks: number;
    forks: number;
    comments: CommunityComment[];
    pinned?: boolean;
}

export interface CommunityQuery {
    channel: CommunityChannelId;
    board: CommunityBoardId | "all";
    tags: string[];
    topic: string | null;
    series?: string | null;
    keyword: string;
    sort: CommunitySortMode;
}

export interface NewPostDraft {
    board: CommunityBoardId;
    kind: CommunityPostKind;
    title: string;
    summary: string;
    markdown?: string;
    coverImageUrl?: string;
    beforeImageUrl?: string;
    afterImageUrl?: string;
    seriesTitle?: string;
    tags: Partial<Record<TagDimensionKey, string[]>>;
    topics: string[];
    workflowJsonText?: string;
    workflowCategory?: WorkflowCategory;
    minVram?: string;
    templatePayload?: TemplatePayload;
    pollOptionLabels?: string[];
}

export interface WorkflowValidationResult {
    valid: boolean;
    slots: string[];
    workflowJson?: Record<string, unknown>;
    error?: string;
}

export interface CloneTemplateResult {
    projectId: string;
    requiredNodes: string[];
    requiredModels: string[];
}

export interface CommunityRepository {
    listPosts(): CommunityPost[];
    getPost(postId: string): CommunityPost | undefined;
    queryPosts(query: CommunityQuery): CommunityPost[];
    createPost(draft: NewPostDraft): CommunityPost;
    addComment(postId: string, content: string, showcase?: ShowcaseAttachment): CommunityComment | undefined;
    acceptAnswer(postId: string, commentId: string): boolean;
    toggleLike(postId: string): { liked: boolean; likes: number };
    toggleBookmark(postId: string): { bookmarked: boolean; bookmarks: number };
    verifyWorkflowRun(postId: string): { accepted: boolean; verifiedRuns: number };
    votePoll(postId: string, optionId: string): { accepted: boolean };
    installWorkflow(postId: string): { installed: boolean; forks: number };
    cloneCanvasTemplate(postId: string): CloneTemplateResult;
}
