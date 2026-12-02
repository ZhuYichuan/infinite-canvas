// PROTOTYPE: Three structural variants of the Community page (ComfyUI + LLM/AI Knowledge + Multi-Board/Tag), switchable via `?variant=A|B|C`, on `/community`.
import { useSearchParams } from "react-router-dom";

import { PrototypeSwitcher, type PrototypeVariantOption } from "@/components/prototype/prototype-switcher";
import { PrototypeComposerModal } from "./components/prototype-composer-modal";
import { useCommunityPrototype } from "./use-community-prototype";
import { VariantAFeed } from "./variants/variant-a-feed";
import { VariantBGallery } from "./variants/variant-b-gallery";
import { VariantCWorkspace } from "./variants/variant-c-workspace";

const COMMUNITY_VARIANTS: PrototypeVariantOption[] = [
    { key: "A", label: "三栏社区信息流" },
    { key: "B", label: "视觉画廊与标签矩阵" },
    { key: "C", label: "三栏分屏知识工作台" },
];

export default function CommunityPage() {
    const [searchParams] = useSearchParams();
    const rawVariant = searchParams.get("variant")?.toUpperCase() ?? "A";
    const variant = COMMUNITY_VARIANTS.some((v) => v.key === rawVariant) ? rawVariant : "A";

    const state = useCommunityPrototype();

    const statusSummary = `${state.filteredPosts.length}/${state.posts.length} 内容 · ${state.selectedTags.length} 标签`;

    return (
        <div className="relative h-full overflow-hidden bg-background text-stone-800 dark:text-stone-100">
            {variant === "A" && <VariantAFeed state={state} />}
            {variant === "B" && <VariantBGallery state={state} />}
            {variant === "C" && <VariantCWorkspace state={state} />}

            <PrototypeComposerModal
                open={state.composerOpen}
                onClose={() => state.setComposerOpen(false)}
                onPublish={state.createPost}
            />

            <PrototypeSwitcher variants={COMMUNITY_VARIANTS} current={variant} statusSummary={statusSummary} />
        </div>
    );
}
