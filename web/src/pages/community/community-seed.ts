import { getDefaultComfyWorkflowItems } from "@/services/api/comfyui-default-workflows";
import type { WorkflowCategory } from "@/stores/use-config-store";
import { CanvasNodeType } from "@/types/canvas";
import type {
    CommunityBoardMeta,
    CommunityChannelMeta,
    CommunityPost,
    TagDimensionMeta,
} from "./community-types";

export const COMMUNITY_CHANNELS: CommunityChannelMeta[] = [
    { id: "all", label: "综合发现" },
    { id: "visual", label: "视觉与画布" },
    { id: "llm", label: "AI 与大模型" },
    { id: "exchange", label: "问答与活动" },
];

export const COMMUNITY_BOARDS: CommunityBoardMeta[] = [
    {
        id: "square",
        label: "画布广场 & 灵感接龙",
        shortLabel: "画布广场",
        channel: "visual",
        description: "日常作品晒图、Before/After 对比与评论区返图交作业",
    },
    {
        id: "workflows",
        label: "工作流集市",
        shortLabel: "工作流集市",
        channel: "visual",
        description: "符合 _meta.title 槽位标准的 ComfyUI 工作流，标注显存与依赖并支持一键安装",
        badge: "可直接跑",
    },
    {
        id: "templates",
        label: "画布模板 & 流水线",
        shortLabel: "画布模板",
        channel: "visual",
        description: "多节点串联的完整画布工程，支持一键复刻并在画布编辑器中直接打开",
    },
    {
        id: "knowledge",
        label: "AI 与大模型知识",
        shortLabel: "大模型知识",
        channel: "llm",
        description: "LLM 原理、Prompt/上下文工程、RAG、微调量化、Agent 与本地部署长文专栏",
        badge: "专栏",
        preferListLayout: true,
    },
    {
        id: "cross_plugins",
        label: "跨界玩法 & 插件资产",
        shortLabel: "跨界与插件",
        channel: "llm",
        description: "LLM × 视觉自动化、MCP 编排、画布节点插件与运镜/音色资产包",
        badge: "New",
    },
    {
        id: "qa_events",
        label: "问答急救 & 社区活动",
        shortLabel: "问答与活动",
        channel: "exchange",
        description: "ComfyUI 报错互助、LLM 部署答疑、社区投票与每周创作挑战",
        preferListLayout: true,
    },
];

export const TAG_DIMENSIONS: TagDimensionMeta[] = [
    {
        key: "format",
        label: "内容形态",
        tags: ["深度长文", "系列教程", "画布模板", "ComfyUI工作流", "作品展示", "代码实战", "节点插件", "问答求助", "投票对比"],
    },
    {
        key: "domain",
        label: "AI 领域与模态",
        tags: ["大语言模型(LLM)", "Agent智能体", "MCP与Skills", "Prompt工程", "RAG知识库", "微调与量化", "本地部署", "多模态(VLM)", "文生图", "图生图", "局部重绘", "全能视频", "首尾帧视频", "音频合成"],
    },
    {
        key: "stack",
        label: "模型与工具栈",
        tags: ["Qwen", "DeepSeek", "Claude", "Gemini", "Ollama", "vLLM", "Flux.2", "MiniMax H3", "ComfyUI", "Z-Image"],
    },
    {
        key: "scene",
        label: "场景与定位",
        tags: ["零基础科普", "避坑指南", "Vibe Coding", "短剧分镜", "电商设计", "效率工具", "科研学习", "开源项目"],
    },
    {
        key: "hardware",
        label: "硬件与环境",
        tags: ["8G显存", "16G-24G", "Mac/Apple Silicon", "纯云端/API", "零插件原生", "FP8极速", "INT8量化"],
    },
    {
        key: "intent",
        label: "交流意图",
        tags: ["经验分享", "交作业", "已解决", "求工作流", "报错求助", "效果对比", "开源共享"],
    },
];

export const HOT_TOPICS = [
    "上下文工程",
    "SelfLift超分",
    "本地Agent",
    "低显存方案",
    "每周短片挑战",
    "MCP自动化",
    "分镜流水线",
    "GGUF量化选型",
];

export const SERIES_COLLECTIONS = [
    { id: "s1", title: "从零玩转本地大模型部署与量化", count: 8 },
    { id: "s2", title: "Agent × MCP 自动编排无限画布实战", count: 5 },
    { id: "s3", title: "ComfyUI 零基础到多模态视频工作流", count: 12 },
];

const builtinWorkflows = getDefaultComfyWorkflowItems();

function findBuiltinJson(category: WorkflowCategory): Record<string, unknown> {
    return (
        builtinWorkflows.find((item) => item.category === category && item.isDefault)?.json ??
        builtinWorkflows[0]?.json ??
        {}
    );
}

export function createInitialCommunityPosts(): CommunityPost[] {
    return [
        {
            id: "post-llm-quant-guide",
            board: "knowledge",
            kind: "article",
            pinned: true,
            title: "一篇讲透 LLM 量化：GGUF、AWQ、FP8 与 INT8 在本地部署时到底怎么选？",
            summary: "很多同学在本地用 Ollama / vLLM 跑 Qwen 或 DeepSeek，或者在 ComfyUI 里用 INT8/FP8 权重时经常纠结精度损失。本文结合显存公式与实测困惑度对比给出决策树。",
            series: { title: "从零玩转本地大模型部署与量化", part: "第 3 篇" },
            readingMinutes: 8,
            author: { name: "林知行", badge: "大模型专栏作者", avatarText: "林" },
            createdAt: "2 小时前",
            coverGradient: "from-indigo-500/20 via-sky-500/10 to-emerald-500/15",
            tags: {
                format: ["深度长文", "系列教程"],
                domain: ["大语言模型(LLM)", "微调与量化", "本地部署"],
                stack: ["Qwen", "DeepSeek", "Ollama", "vLLM"],
                scene: ["零基础科普", "避坑指南"],
                hardware: ["8G显存", "16G-24G", "Mac/Apple Silicon"],
                intent: ["经验分享", "效果对比"],
            },
            topics: ["GGUF量化选型", "低显存方案"],
            likes: 342,
            bookmarks: 518,
            forks: 0,
            markdown: `## 为什么必须理解量化格式？

无论你在本地跑 14B/32B 大语言模型，还是在 ComfyUI 中加载 MiniMax H3 的 INT8 / FP8 权重，核心矛盾始终是 **显存带宽与容量限制**。

### 1. 常见量化体系速查

| 格式 | 主战场 | 典型位宽 | 核心特点 |
| :--- | :--- | :--- | :--- |
| **GGUF (K-Quants / IQ)** | llama.cpp / Ollama / Mac | 3~6 bit | 对 CPU/GPU 混合推理和 Apple Silicon 极其友好，\`Q4_K_M\` 是甜点位 |
| **AWQ** | vLLM / 高并发服务 | 4 bit | 保留 1% 关键权重通道不量化，吞吐高、适合服务端部署 |
| **FP8 (E4M3)** | RTX 40/50 系显卡 | 8 bit | 硬件 TensorCore 原生加速，几乎无损且速度翻倍 |
| **INT8 (Smooth/Rot)** | 30系或无 FP8 加速硬件 | 8 bit | 通过旋转/平滑消除离群值，老卡跑大模型和视频生成的救星 |

### 2. 显存粗略估算代码

\`\`\`ts
export function estimateModelVramGb(paramsBillion: number, bitsPerWeight: number): number {
  const weightsGb = (paramsBillion * 1e9 * (bitsPerWeight / 8)) / 1024 ** 3;
  return Number((weightsGb * 1.2).toFixed(1));
}
\`\`\`

### 3. 实战选型建议

1. **Mac 统一内存（M 系列）**：优先选 \`GGUF Q4_K_M\` 或 \`MLX 4bit\`，性价比最高。
2. **RTX 4090 / 5090 单卡**：LLM 服务端优先 \`AWQ\` 或 \`FP8\`；视觉模型优先 \`FP8\`。
3. **3090 / 12G~16G 显存卡**：优先 \`INT8 旋转量化\` 或 \`IQ4_XS\`，稳住画质同时防 OOM。`,
            comments: [
                {
                    id: "c1",
                    author: "阿哲_AI",
                    authorRole: "认证创作者",
                    createdAt: "1 小时前",
                    content: "补充一条实测：32B 模型用 Q4_K_M 在 24G 卡上如果开 32K 上下文，KV Cache 会把显存顶爆，建议把 KV Cache 也开成 q8_0。",
                },
            ],
        },
        {
            id: "post-workflow-h3-selflift",
            board: "workflows",
            kind: "workflow",
            pinned: true,
            title: "MiniMax H3 全能参考视频（INT8 6步 SelfLift 渐进超分版）",
            summary: "社区实测最稳的低显存高质量全能参考视频流：支持最多 9 张参考图 + 3 视频 + 3 音频联动，16G~24G 显存即可 6 步出片。",
            author: { name: "系统官方 · 工作流组", badge: "官方认证", avatarText: "官" },
            createdAt: "4 小时前",
            coverGradient: "from-amber-500/20 via-orange-500/10 to-rose-500/15",
            tags: {
                format: ["ComfyUI工作流"],
                domain: ["全能视频", "音频合成"],
                stack: ["MiniMax H3", "ComfyUI"],
                scene: ["短剧分镜", "开源项目"],
                hardware: ["16G-24G", "INT8量化"],
                intent: ["开源共享", "经验分享"],
            },
            topics: ["SelfLift超分", "低显存方案"],
            workflowAsset: {
                category: "omniVideo",
                minVram: "16 GB",
                quant: "INT8 · 6步 SelfLift",
                slots: ["prompt", "width", "height", "duration", "ref_image_01..09", "ref_video_01..03", "ref_audio_01..03", "step"],
                requiredNodes: ["ComfyUI-KJNodes", "ComfyLiterals", "comfyui-SelfLift"],
                requiredModels: ["Minimax-h3_Singularity_ref2va_v1.3_int8.safetensors", "SelfLift 3D 卷积超分模型"],
                verifiedRuns: 186,
                workflowJson: findBuiltinJson("omniVideo"),
            },
            likes: 279,
            bookmarks: 412,
            forks: 186,
            comments: [
                {
                    id: "c3",
                    author: "导演老K",
                    createdAt: "3 小时前",
                    content: "RTX 4080 16G 实测 1344×768 5秒稳出，人物动作连贯度比 4 步版本提升明显。",
                    showcaseAttachment: {
                        imageUrl: "https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&q=80",
                        caption: "交作业：雨夜霓虹街景 + 运镜推近",
                        paramsSummary: "1344×768 · 6步 · 1参考图 + 1环境音",
                    },
                },
            ],
        },
        {
            id: "post-cross-llm-canvas-mcp",
            board: "cross_plugins",
            kind: "article",
            title: "LLM × 无限画布实战：用 Claude / Qwen + MCP 协议自动把小说拆成 12 个分镜节点",
            summary: "通过 Canvas Agent 的 MCP 工具，让大语言模型直接读取剧本，在画布上自动创建角色卡、分镜提示词节点并连线至视频节点。",
            series: { title: "Agent × MCP 自动编排无限画布实战", part: "第 1 篇" },
            readingMinutes: 6,
            author: { name: "Kuroki", badge: "MCP 开发者", avatarText: "K" },
            createdAt: "6 小时前",
            coverGradient: "from-violet-500/20 via-fuchsia-500/10 to-blue-500/15",
            tags: {
                format: ["深度长文", "代码实战"],
                domain: ["Agent智能体", "MCP与Skills", "Prompt工程"],
                stack: ["Claude", "Qwen", "ComfyUI"],
                scene: ["Vibe Coding", "短剧分镜", "效率工具"],
                hardware: ["纯云端/API", "16G-24G"],
                intent: ["经验分享", "开源共享"],
            },
            topics: ["MCP自动化", "本地Agent", "分镜流水线"],
            likes: 215,
            bookmarks: 389,
            forks: 47,
            markdown: `## 核心思路：让文本 Agent 成为画布“导演”

很多创作者做 AI 短片最累的不是生图，而是**拆解分镜、保持角色称呼一致（\`@图1\` / \`<Picture 1>\`）以及手动拖线**。

### 系统提示词（System Prompt）关键约束

\`\`\`markdown
你是一名视觉分镜导演，负责调用画布 MCP 工具：
1. 先创建角色参考图占位节点，标题严格使用英文短标识；
2. 每幕生成 1 个 Text 节点（中文画面描述 + 运镜指令）和 1 个 Video 节点；
3. 自动建立 \`角色图 -> Video\` 与 \`分镜Text -> Video\` 的连线，确保不超 9 图上限。
\`\`\``,
            comments: [],
        },
        {
            id: "post-template-ecommerce",
            board: "templates",
            kind: "template",
            title: "电商产品图「一键换景 + 局部精修 + 展示短视频」全链路画布模板",
            summary: "包含标准节点的商业级画布工程：商品参考图 → 卖点提示词 → Qwen 2.1 场景融合 → H3 动态展示视频。点击即可复刻为本地画布项目。",
            author: { name: "设计狮阿南", badge: "模板达人", avatarText: "南" },
            createdAt: "昨天",
            coverImageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
            tags: {
                format: ["画布模板"],
                domain: ["图生图", "局部重绘", "首尾帧视频", "多模态(VLM)"],
                stack: ["Qwen", "Flux.2", "MiniMax H3", "ComfyUI"],
                scene: ["电商设计", "效率工具"],
                hardware: ["16G-24G"],
                intent: ["开源共享", "交作业"],
            },
            topics: ["分镜流水线"],
            templateNodes: [
                { label: "商品参考图", type: "image" },
                { label: "场景与卖点描述", type: "text" },
                { label: "Qwen 2.1 场景融合", type: "image" },
                { label: "H3 展示短视频", type: "video" },
            ],
            templatePayload: {
                title: "模板：电商产品一键换景与视频化",
                requiredNodes: ["ComfyUI-KJNodes", "comfyui-SelfLift"],
                requiredModels: ["Qwen-Image-2.1", "Minimax-h3_Singularity_ref2va_v1.3_int8.safetensors"],
                nodes: [
                    {
                        id: "tpl-img-ref",
                        type: CanvasNodeType.Image,
                        title: "image-01",
                        position: { x: 80, y: 120 },
                        width: 320,
                        height: 320,
                        metadata: { status: "idle", prompt: "商品白底参考图（请拖入你的产品图片）" },
                    },
                    {
                        id: "tpl-txt-prompt",
                        type: CanvasNodeType.Text,
                        title: "text-01",
                        position: { x: 80, y: 480 },
                        width: 320,
                        height: 180,
                        metadata: {
                            status: "success",
                            prompt: "极简大理石台面，柔和清晨自然光，浅景深商业摄影质感，保留 @image-01 产品主体细节",
                        },
                    },
                    {
                        id: "tpl-img-scene",
                        type: CanvasNodeType.Image,
                        title: "image-02",
                        position: { x: 500, y: 200 },
                        width: 420,
                        height: 420,
                        metadata: {
                            status: "idle",
                            prompt: "商业精修主视觉，参考 @image-01 主体，应用 @text-01 光影描述",
                            size: "1:1",
                        },
                    },
                    {
                        id: "tpl-vid-promo",
                        type: CanvasNodeType.Video,
                        title: "video-01",
                        position: { x: 1020, y: 200 },
                        width: 420,
                        height: 240,
                        metadata: {
                            status: "idle",
                            prompt: "镜头围绕 @image-02 缓慢右摇推进，自然光影微动，5秒展示短片",
                            seconds: "5",
                        },
                    },
                ],
                connections: [
                    { id: "conn-1", fromNodeId: "tpl-img-ref", toNodeId: "tpl-img-scene", kind: "input" },
                    { id: "conn-2", fromNodeId: "tpl-txt-prompt", toNodeId: "tpl-img-scene", kind: "input" },
                    { id: "conn-3", fromNodeId: "tpl-img-scene", toNodeId: "tpl-vid-promo", kind: "input" },
                ],
            },
            likes: 198,
            bookmarks: 310,
            forks: 94,
            comments: [],
        },
        {
            id: "post-square-before-after",
            board: "square",
            kind: "showcase",
            title: "用 Qwen-Image-2.1 + 局部重绘把随手拍的桌面耳机改造成赛博广告大片（附对比）",
            summary: "保持耳机本体 100% 不变形，只对背景和桌面反光做重绘 + 调色，评论区欢迎交作业！",
            author: { name: "光影拾荒者", avatarText: "光" },
            createdAt: "昨天",
            coverImageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80",
            beforeImageUrl: "https://images.unsplash.com/photo-1583394838336-acd977736f90?w=800&q=80",
            afterImageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80",
            tags: {
                format: ["作品展示"],
                domain: ["局部重绘", "文生图"],
                stack: ["Qwen", "Flux.2", "ComfyUI"],
                scene: ["电商设计"],
                hardware: ["8G显存", "FP8极速"],
                intent: ["交作业", "效果对比"],
            },
            topics: ["每周短片挑战"],
            likes: 164,
            bookmarks: 120,
            forks: 28,
            comments: [
                {
                    id: "c5",
                    author: "橘子汽水",
                    createdAt: "18 小时前",
                    content: "用你的思路试了一下自己的机械键盘，金属质感太顶了！",
                    showcaseAttachment: {
                        imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600&q=80",
                        caption: "交作业：客制化键盘桌面夜景重绘",
                        paramsSummary: "Qwen-Image 局部重绘 · 9:16 · 4K",
                    },
                },
            ],
        },
        {
            id: "post-knowledge-context-eng",
            board: "knowledge",
            kind: "article",
            title: "从 Prompt Engineering 到 Context Engineering：写给 Agent 开发者的上下文工程手册",
            summary: "为什么你的 AI 助手对话超过 10 轮就开始失忆或乱调用工具？核心不在“提示词写得不够礼貌”，而在上下文窗口的预算管理与结构化隔离。",
            series: { title: "Agent × MCP 自动编排无限画布实战", part: "第 2 篇" },
            readingMinutes: 10,
            author: { name: "SoraLin", badge: "Agent 架构师", avatarText: "S" },
            createdAt: "2 天前",
            coverGradient: "from-emerald-500/20 via-teal-500/10 to-cyan-500/15",
            tags: {
                format: ["深度长文"],
                domain: ["Prompt工程", "Agent智能体", "RAG知识库", "大语言模型(LLM)"],
                stack: ["Claude", "Gemini", "Qwen"],
                scene: ["Vibe Coding", "避坑指南"],
                hardware: ["纯云端/API"],
                intent: ["经验分享"],
            },
            topics: ["上下文工程", "本地Agent"],
            likes: 412,
            bookmarks: 690,
            forks: 0,
            markdown: `## 什么是 Context Engineering（上下文工程）？

Prompt 关注的是**单次指令怎么写清楚**；而 Context Engineering 关注的是**在有限的上下文窗口内，动态塞入哪些记忆、工具返回、代码片段和约束，才能让模型稳定做对决策**。

### 推荐实践
1. **System Prompt 保持稳定前缀**（命中 KV Prompt Cache，降低首字延迟与成本）；
2. **大工具输出按需摘要**，只把错误行和路径留给主推理循环；
3. **规则持久化到项目文档（如 \`AGENTS.md\`）**，而非依赖聊天记录。`,
            comments: [],
        },
        {
            id: "post-qa-oom-h3",
            board: "qa_events",
            kind: "qa",
            qaStatus: "solved",
            title: "[已解决] RTX 4060 Ti 16G 跑 MiniMax H3 每次在 VAE 解码时 CUDA OOM 怎么办？",
            summary: "前面 6 步采样跑得飞快，一到视频 VAE Decode 就显存爆炸退出，已经试过重启 ComfyUI 了。",
            author: { name: "萌新小陈", avatarText: "陈" },
            createdAt: "5 小时前",
            tags: {
                format: ["问答求助"],
                domain: ["全能视频"],
                stack: ["MiniMax H3", "ComfyUI"],
                scene: ["避坑指南"],
                hardware: ["16G-24G"],
                intent: ["报错求助", "已解决"],
            },
            topics: ["低显存方案"],
            likes: 46,
            bookmarks: 89,
            forks: 0,
            comments: [
                {
                    id: "c6",
                    author: "硬件老法师",
                    authorRole: "热心解答",
                    createdAt: "4 小时前",
                    isAcceptedAnswer: true,
                    content: "这是经典现象：**采样时权重占着显存，VAE 视频解码瞬间需要大量临时激活空间**。建议在视频参数面板选 1344×768 黄金中位档，或在 ComfyUI 启动参数加上 `--lowvram`。",
                },
            ],
        },
        {
            id: "post-qa-ollama-toolcall",
            board: "qa_events",
            kind: "qa",
            qaStatus: "open",
            title: "本地 Ollama 跑 Qwen3 做 Function Calling 时，偶尔返回半截 JSON 怎么稳定约束？",
            summary: "用 OpenAI 兼容接口调本地 14B 模型做画布节点生成，大约 10% 概率会在复杂嵌套对象里少个右括号，大家是用 Grammar 还是 Retry？",
            author: { name: "全栈阿明", avatarText: "明" },
            createdAt: "3 小时前",
            tags: {
                format: ["问答求助", "代码实战"],
                domain: ["大语言模型(LLM)", "Agent智能体", "本地部署"],
                stack: ["Ollama", "Qwen", "vLLM"],
                scene: ["Vibe Coding", "避坑指南"],
                hardware: ["16G-24G", "Mac/Apple Silicon"],
                intent: ["报错求助"],
            },
            topics: ["本地Agent", "GGUF量化选型"],
            likes: 23,
            bookmarks: 34,
            forks: 0,
            comments: [
                {
                    id: "c7",
                    author: "Kuroki",
                    createdAt: "1 小时前",
                    content: "建议直接开启 Ollama 的 `format` JSON Schema 参数（基于 GBNF 语法采样约束），或者上 vLLM 的 `guided_json`。",
                },
            ],
        },
        {
            id: "post-workflow-qwen-t2i",
            board: "workflows",
            kind: "workflow",
            title: "Qwen-Image-2.1 全能生图 & 多图融图工作流（支持 4K 比例锁定）",
            summary: "出厂标配增强版：支持参考图自由混合与 `<image1>` 声明式引用，解决带参考图时画幅被原图比例锁死的问题。",
            author: { name: "系统官方 · 图像组", badge: "官方认证", avatarText: "图" },
            createdAt: "3 天前",
            coverImageUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&q=80",
            tags: {
                format: ["ComfyUI工作流"],
                domain: ["文生图", "图生图"],
                stack: ["Qwen", "ComfyUI"],
                scene: ["电商设计", "效率工具"],
                hardware: ["16G-24G", "零插件原生"],
                intent: ["开源共享"],
            },
            topics: ["分镜流水线"],
            workflowAsset: {
                category: "t2i",
                minVram: "12 GB",
                quant: "FP8",
                slots: ["prompt", "width", "height", "seed", "ref_image_01..03"],
                requiredNodes: ["ComfyUI 原生内置节点"],
                requiredModels: ["Qwen-Image-2.1"],
                verifiedRuns: 420,
                workflowJson: findBuiltinJson("t2i"),
            },
            likes: 310,
            bookmarks: 470,
            forks: 420,
            comments: [],
        },
        {
            id: "post-plugin-storyboard",
            board: "cross_plugins",
            kind: "plugin",
            title: "画布插件 + 资产包分享：电影级 20 组运镜提示词 & 3D 全景节点插件",
            summary: "把无限画布内置的 360° 全景插件和 20 套专业运镜调度词（希区柯克、子弹时间、FPV 穿越）打包整理，并附赠运镜组合对照表。",
            author: { name: "七月映画", badge: "插件开发者", avatarText: "七" },
            createdAt: "4 天前",
            coverGradient: "from-cyan-500/20 via-blue-500/10 to-indigo-500/15",
            tags: {
                format: ["节点插件", "系列教程"],
                domain: ["Prompt工程", "全能视频"],
                stack: ["ComfyUI", "MiniMax H3"],
                scene: ["短剧分镜", "开源项目"],
                hardware: ["零插件原生"],
                intent: ["开源共享", "经验分享"],
            },
            topics: ["分镜流水线", "每周短片挑战"],
            likes: 152,
            bookmarks: 294,
            forks: 73,
            comments: [],
        },
        {
            id: "post-events-poll",
            board: "qa_events",
            kind: "poll",
            title: "[社区投票 & 第 12 期挑战] 下个月优先适配哪类大模型 / ComfyUI 节点能力？",
            summary: "欢迎大家投票并留言许愿！同时本周创作挑战主题为 #每周短片挑战：用不超过 5 个画布节点讲完一个 6 秒反转故事。",
            author: { name: "社区运营组", badge: "官方", avatarText: "活" },
            createdAt: "1 天前",
            coverGradient: "from-rose-500/20 via-amber-500/10 to-orange-500/15",
            tags: {
                format: ["投票对比"],
                domain: ["Agent智能体", "RAG知识库", "音频合成"],
                stack: ["Qwen", "DeepSeek", "ComfyUI", "MiniMax H3"],
                scene: ["效率工具"],
                hardware: ["纯云端/API"],
                intent: ["效果对比"],
            },
            topics: ["每周短片挑战", "MCP自动化"],
            pollOptions: [
                { id: "opt1", label: "画布内置本地 LLM/RAG 对话与分镜规划节点", votes: 148 },
                { id: "opt2", label: "一键导出整套画布为可分享网页/模板包", votes: 112 },
                { id: "opt3", label: "ComfyUI 音频对口型（LipSync）标准工作流适配", votes: 95 },
                { id: "opt4", label: "多 GPU 算力主机自动负载均衡调度", votes: 61 },
            ],
            likes: 98,
            bookmarks: 42,
            forks: 0,
            comments: [],
        },
    ];
}
