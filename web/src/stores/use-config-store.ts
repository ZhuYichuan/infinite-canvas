import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { nanoid } from "nanoid";

import { localForageStorage } from "@/lib/localforage-storage";
import { getModelProfile } from "@/services/api/models";
import type { ModelSupportedTools } from "@/services/api/models/types";

import {
    DEFAULT_BUILTIN_COMFYUI_FRAME_VIDEO_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_I2I_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_INPAINT_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_QWEN_IMAGE_21_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_T2I_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_TEXT_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_VIDEO_WORKFLOW,
    DEFAULT_CLOUD_COMFYUI_FRAME_VIDEO_WORKFLOW,
    DEFAULT_CLOUD_COMFYUI_I2I_WORKFLOW,
    DEFAULT_CLOUD_COMFYUI_INPAINT_WORKFLOW,
    DEFAULT_CLOUD_COMFYUI_T2I_WORKFLOW,
    DEFAULT_CLOUD_COMFYUI_TEXT_WORKFLOW,
    DEFAULT_CLOUD_COMFYUI_VIDEO_WORKFLOW,
    DEFAULT_LOCAL_COMFYUI_FRAME_VIDEO_WORKFLOW,
    DEFAULT_LOCAL_COMFYUI_I2I_WORKFLOW,
    DEFAULT_LOCAL_COMFYUI_INPAINT_WORKFLOW,
    DEFAULT_LOCAL_COMFYUI_T2I_WORKFLOW,
    DEFAULT_LOCAL_COMFYUI_TEXT_WORKFLOW,
    DEFAULT_LOCAL_COMFYUI_VIDEO_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_AUDIO_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_FACE_REFINE_WORKFLOW,
    DEFAULT_BUILTIN_COMFYUI_DEPTH_VIDEO_WORKFLOW,
    getDefaultComfyuiWorkflows,
    getDefaultComfyWorkflowItems,
} from "@/services/api/comfyui-default-workflows";
import { DEFAULT_AUDIO_VOICE, normalizeAudioVoiceValue } from "@/lib/audio-generation";
import i18n from "@/i18n";

export type ApiCallFormat = "openai" | "gemini" | "comfyui";
export type ModelCapability = "image" | "video" | "text" | "audio";
export type ReasoningEffort = "auto" | "low" | "medium" | "high" | "xhigh";

export type WorkflowCategory = "t2i" | "i2i" | "inpaint" | "text" | "omniVideo" | "frameVideo" | "audio" | "faceRefine" | "depthVideo" | "superResolve" | "angle" | "upscale";

export const WORKFLOW_CATEGORY_TO_CHANNEL_FIELD: Record<WorkflowCategory, keyof ModelChannel> = {
    t2i: "comfyuiT2iWorkflow",
    i2i: "comfyuiI2iWorkflow",
    inpaint: "comfyuiInpaintWorkflow",
    text: "comfyuiTextWorkflow",
    omniVideo: "comfyuiVideoWorkflow",
    frameVideo: "comfyuiFrameVideoWorkflow",
    audio: "comfyuiAudioWorkflow",
    faceRefine: "comfyuiFaceRefineWorkflow",
    depthVideo: "comfyuiDepthVideoWorkflow",
    superResolve: "comfyuiSuperResolveWorkflow",
    angle: "comfyuiAngleWorkflow",
    upscale: "comfyuiUpscaleWorkflow",
};

export type ToolbarConfig = {
    ids: string[];
    showLabels: boolean;
};

export type ComfyWorkflowItem = {
    id: string;
    name: string;
    category: WorkflowCategory;
    json: Record<string, unknown>;
    createdAt: number;
    isBuiltin?: boolean;
    isDefault?: boolean;
    description?: string;
};

export type ComfyuiWorkflow = {
    name: string;
    json: Record<string, unknown>;
    createdAt: number;
    isBuiltin?: boolean;
};

export type ChannelModel = {
    name: string;
    capability: ModelCapability;
    script?: string;
    comfyuiWorkflow?: ComfyuiWorkflow;
    supportedTools?: ModelSupportedTools;
};

export type ChannelTools = {
    faceRefine?: ComfyuiWorkflow;
    depthVideo?: ComfyuiWorkflow;
    maskEdit?: ComfyuiWorkflow;
    inpaint?: ComfyuiWorkflow;
};

export type ModelChannel = {
    id: string;
    name: string;
    baseUrl: string;
    apiKey: string;
    apiFormat: ApiCallFormat;
    models: ChannelModel[];
    comfyuiProxyUrl?: string;
    comfyuiProxyToken?: string;
    supportedModelIds?: string[];
    workflows?: ComfyWorkflowItem[];
    tools?: ChannelTools;
    comfyuiT2iWorkflow?: ComfyuiWorkflow;
    comfyuiI2iWorkflow?: ComfyuiWorkflow;
    comfyuiInpaintWorkflow?: ComfyuiWorkflow;
    comfyuiTextWorkflow?: ComfyuiWorkflow;
    comfyuiVideoWorkflow?: ComfyuiWorkflow;
    comfyuiFrameVideoWorkflow?: ComfyuiWorkflow;
    comfyuiSuperResolveWorkflow?: ComfyuiWorkflow;
    comfyuiAngleWorkflow?: ComfyuiWorkflow;
    comfyuiUpscaleWorkflow?: ComfyuiWorkflow;
    comfyuiAudioWorkflow?: ComfyuiWorkflow;
    comfyuiFaceRefineWorkflow?: ComfyuiWorkflow;
    comfyuiDepthVideoWorkflow?: ComfyuiWorkflow;
};

export type AiConfig = {
    channelMode: "remote" | "local";
    baseUrl: string;
    apiKey: string;
    apiFormat: ApiCallFormat;
    channels: ModelChannel[];
    channelId?: string;
    workflowId?: string;
    model: string;
    imageModel: string;
    videoModel: string;
    textModel: string;
    audioModel: string;
    audioVoice: string;
    audioFormat: string;
    audioSpeed: string;
    audioInstructions: string;
    audioSeconds: string;
    videoSeconds: string;
    videoMode: string;
    vquality: string;
    videoGenerateAudio: string;
    videoWatermark: string;
    systemPrompt: string;
    reasoningEffort: ReasoningEffort;
    models: string[];
    quality: string;
    size: string;
    background: string;
    count: string;
    canvasImageCount: string;
    toolbar?: ToolbarConfig;
};

export type WebdavSyncConfig = {
    url: string;
    username: string;
    password: string;
    directory: string;
    lastSyncedAt: string;
};
export type ConfigTabKey = "channels" | "toolbar" | "preferences" | "prompt-sources" | "webdav" | "local-storage";

export const defaultToolbarConfig: ToolbarConfig = {
    ids: [
        "info", "delete", "saveAsset", "download",
        "copyPrompt", "reversePrompt", "replace", "maskEdit", "crop", "split", "upscale", "view"
    ],
    showLabels: false,
};

export const CONFIG_STORE_KEY = "infinite-canvas:ai_config_store";
const CHANNEL_MODEL_SEPARATOR = "::";

/** Builtin channel default models with precise model names and capabilities. */
export const COMFYUI_BUILTIN_DEFAULT_MODELS: ChannelModel[] = [
    { name: "Z-Image-Turbo", capability: "image", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_T2I_WORKFLOW },
    { name: "Flux2.Dev", capability: "image", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_I2I_WORKFLOW },
    { name: "Qwen-Image-2.1", capability: "image", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_QWEN_IMAGE_21_WORKFLOW },
    { name: "Qwen-Image Inpaint", capability: "image", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_INPAINT_WORKFLOW },
    { name: "Qwen3.5 4B", capability: "text", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_TEXT_WORKFLOW },
    { name: "MiniMax H3 全能 (INT8 6步 SelfLift)", capability: "video", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_VIDEO_WORKFLOW },
    { name: "MiniMax H3 首尾帧 (INT8 6步 SelfLift)", capability: "video", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_FRAME_VIDEO_WORKFLOW },
    { name: "MiniMax Music 03", capability: "audio", comfyuiWorkflow: DEFAULT_BUILTIN_COMFYUI_AUDIO_WORKFLOW },
];

export const COMFYUI_LOCAL_DEFAULT_MODELS: ChannelModel[] = COMFYUI_BUILTIN_DEFAULT_MODELS;
export const COMFYUI_CLOUD_DEFAULT_MODELS: ChannelModel[] = COMFYUI_BUILTIN_DEFAULT_MODELS;
export const COMFYUI_DEFAULT_MODELS: ChannelModel[] = COMFYUI_BUILTIN_DEFAULT_MODELS;

/**
 * 默认主机支持的视频模型 ID 清单（开箱即用支持 2 款 MiniMax H3 FP8 极速 + 4 款 INT8 量化模型）
 */
export const DEFAULT_SUPPORTED_VIDEO_MODEL_IDS: string[] = [
    "omni-video-minimax-h3-fp8-4step-pdmd",
    "frame-video-minimax-h3-fp8-4step-pdmd",
    "omni-video-minimax-h3-int8-6step-selflift",
    "frame-video-minimax-h3-int8-6step-selflift",
    "omni-video-minimax-h3-int8-6step-pika",
    "frame-video-minimax-h3-int8-6step-pika",
];

/**
 * 历史默认视频模型集合。
 * 用于识别「该主机的支持模型清单来自旧版默认值」，从而自动补齐后续新增的内置模型，
 * 避免旧配置永久看不到新模型（该字段无任何 UI 编辑入口）。
 */
export const LEGACY_DEFAULT_SUPPORTED_VIDEO_MODEL_IDS: string[] = [
    "omni-video-minimax-h3-fp8-4step-pdmd",
    "frame-video-minimax-h3-fp8-4step-pdmd",
];

/**
 * 默认主机支持的生图模型 ID 清单（开箱即用支持 2 款标准纯文生图模型）
 * 局部重绘与多图参考已归入图片专属工具
 */
export const DEFAULT_SUPPORTED_IMAGE_MODEL_IDS: string[] = [
    "image-qwen-2.1",
    "image-z-turbo",
];

/**
 * 默认主机支持的文本模型 ID 清单（开箱即用支持 2 款标准文本模型）
 */
export const DEFAULT_SUPPORTED_TEXT_MODEL_IDS: string[] = [
    "text-qwen-35",
];

/**
 * 默认主机支持的音频模型 ID 清单（开箱即用支持 MiniMax Music 03）
 */
export const DEFAULT_SUPPORTED_AUDIO_MODEL_IDS: string[] = [
    "audio-minimax-music-3",
];

/**
 * 默认主机支持的全量工作流模型清单
 */
export const DEFAULT_SUPPORTED_MODEL_IDS: string[] = [
    ...DEFAULT_SUPPORTED_VIDEO_MODEL_IDS,
    ...DEFAULT_SUPPORTED_IMAGE_MODEL_IDS,
    ...DEFAULT_SUPPORTED_TEXT_MODEL_IDS,
    ...DEFAULT_SUPPORTED_AUDIO_MODEL_IDS,
];

/**
 * 校验指定渠道/主机是否支持运行目标工作流模型
 * 若 supportedModelIds 为空或未设置，则依据开箱即用原则默认全支持
 */
export function isModelSupportedByHost(channel: ModelChannel | undefined, modelId: string): boolean {
    if (!channel) return false;
    if (!channel.supportedModelIds || channel.supportedModelIds.length === 0) {
        return true;
    }
    // 兼容历史模型别名映射与已废弃模型回退
    const normalizedId = modelId === "video_minimax_h3_omni" || modelId === "omni-video-minimax-h3-fp8" || modelId === "omni-video-minimax-h3-int8-4step-pdmd"
        ? "omni-video-minimax-h3-fp8-4step-pdmd"
        : modelId === "video_minimax_h3_frame" || modelId === "frame-video-minimax-h3-fp8" || modelId === "frame-video-minimax-h3-int8-4step-pdmd"
        ? "frame-video-minimax-h3-fp8-4step-pdmd"
        : modelId;
    if (channel.supportedModelIds.includes(normalizedId) || channel.supportedModelIds.includes(modelId)) {
        return true;
    }
    // 开箱即用兼容：若主机仅包含历史视频模型配置、尚未显式声明任何生图模型，
    // 则默认对系统内置生图模型放行，避免历史旧配置导致生图模型意外被阻断
    const hasAnyImageConfigured = channel.supportedModelIds.some((id) =>
        DEFAULT_SUPPORTED_IMAGE_MODEL_IDS.includes(id) || id.startsWith("image-")
    );
    if (!hasAnyImageConfigured && (DEFAULT_SUPPORTED_IMAGE_MODEL_IDS.includes(normalizedId) || normalizedId.startsWith("image-"))) {
        return true;
    }

    // 开箱即用兼容：若主机尚未显式声明任何文本模型，
    // 则默认对系统内置文本模型放行，避免历史旧配置导致文本模型意外被阻断
    const hasAnyTextConfigured = channel.supportedModelIds.some((id) =>
        DEFAULT_SUPPORTED_TEXT_MODEL_IDS.includes(id) || id.startsWith("text-")
    );
    if (!hasAnyTextConfigured && (DEFAULT_SUPPORTED_TEXT_MODEL_IDS.includes(normalizedId) || normalizedId.startsWith("text-"))) {
        return true;
    }

    // 开箱即用兼容：若主机尚未显式声明任何音频模型，
    // 则默认对系统内置音频模型放行，避免历史旧配置导致音频模型意外被阻断
    const hasAnyAudioConfigured = channel.supportedModelIds.some((id) =>
        DEFAULT_SUPPORTED_AUDIO_MODEL_IDS.includes(id) || id.startsWith("audio-")
    );
    if (!hasAnyAudioConfigured && (DEFAULT_SUPPORTED_AUDIO_MODEL_IDS.includes(normalizedId) || normalizedId.startsWith("audio-"))) {
        return true;
    }
    return false;
}

export const defaultConfig: AiConfig = {
    channelMode: "local",
    baseUrl: "http://127.0.0.1:8188",
    apiKey: "",
    apiFormat: "comfyui",
    channels: [
        {
            id: "builtin",
            name: "系统内置 ComfyUI",
            baseUrl: "http://127.0.0.1:8188",
            apiKey: "",
            apiFormat: "comfyui",
            comfyuiProxyUrl: "http://127.0.0.1:8188",
            comfyuiProxyToken: "",
            supportedModelIds: [...DEFAULT_SUPPORTED_MODEL_IDS],
            workflows: getDefaultComfyWorkflowItems({ id: "builtin" }),
            comfyuiT2iWorkflow: DEFAULT_BUILTIN_COMFYUI_QWEN_IMAGE_21_WORKFLOW,
            comfyuiI2iWorkflow: DEFAULT_BUILTIN_COMFYUI_QWEN_IMAGE_21_WORKFLOW,
            comfyuiInpaintWorkflow: DEFAULT_BUILTIN_COMFYUI_INPAINT_WORKFLOW,
            comfyuiTextWorkflow: DEFAULT_BUILTIN_COMFYUI_TEXT_WORKFLOW,
            comfyuiVideoWorkflow: DEFAULT_BUILTIN_COMFYUI_VIDEO_WORKFLOW,
            comfyuiFrameVideoWorkflow: DEFAULT_BUILTIN_COMFYUI_FRAME_VIDEO_WORKFLOW,
            comfyuiAudioWorkflow: DEFAULT_BUILTIN_COMFYUI_AUDIO_WORKFLOW,
            tools: {
                faceRefine: DEFAULT_BUILTIN_COMFYUI_FACE_REFINE_WORKFLOW,
                depthVideo: DEFAULT_BUILTIN_COMFYUI_DEPTH_VIDEO_WORKFLOW,
                maskEdit: DEFAULT_BUILTIN_COMFYUI_I2I_WORKFLOW,
                inpaint: DEFAULT_BUILTIN_COMFYUI_INPAINT_WORKFLOW,
            },
            comfyuiFaceRefineWorkflow: DEFAULT_BUILTIN_COMFYUI_FACE_REFINE_WORKFLOW,
            comfyuiDepthVideoWorkflow: DEFAULT_BUILTIN_COMFYUI_DEPTH_VIDEO_WORKFLOW,
            models: COMFYUI_BUILTIN_DEFAULT_MODELS,
        },
    ],
    model: "builtin::Qwen-Image-2.1",
    imageModel: "builtin::Qwen-Image-2.1",
    videoModel: "builtin::MiniMax H3 全能 (INT8 6步 SelfLift)",
    textModel: "builtin::Qwen3.5 4B",
    audioModel: "builtin::MiniMax Music 03",
    audioVoice: DEFAULT_AUDIO_VOICE,
    audioFormat: "mp3",
    audioSpeed: "1",
    audioInstructions: "",
    audioSeconds: "60",
    videoSeconds: "5",
    videoMode: "omni",
    vquality: "720",
    videoGenerateAudio: "true",
    videoWatermark: "false",
    systemPrompt: "",
    reasoningEffort: "auto",
    models: [
        "builtin::Qwen-Image-2.1",
        "builtin::Z-Image-Turbo",
        "builtin::Flux2.Dev",
        "builtin::Qwen-Image Inpaint",
        "builtin::Qwen3.5 4B",
        "builtin::MiniMax H3 全能视频",
        "builtin::MiniMax H3 首尾帧视频",
        "builtin::MiniMax Music 03",
    ],
    quality: "auto",
    size: "512x512",
    background: "",
    count: "1",
    canvasImageCount: "1",
    toolbar: defaultToolbarConfig,
};

export const defaultWebdavSyncConfig: WebdavSyncConfig = {
    url: "",
    username: "",
    password: "",
    directory: "infinite-canvas",
    lastSyncedAt: "",
};

type ConfigStore = {
    config: AiConfig;
    webdav: WebdavSyncConfig;
    isConfigOpen: boolean;
    configTab: ConfigTabKey;
    shouldPromptContinue: boolean;
    setConfig: (config: AiConfig) => void;
    updateConfig: <K extends keyof AiConfig>(key: K, value: AiConfig[K]) => void;
    updateToolbarConfig: (patch: Partial<ToolbarConfig>) => void;
    updateWebdavConfig: <K extends keyof WebdavSyncConfig>(key: K, value: WebdavSyncConfig[K]) => void;
    isAiConfigReady: (config: AiConfig, model: string) => boolean;
    openConfigDialog: (shouldPromptContinue?: boolean, tab?: ConfigTabKey) => void;
    setConfigDialogOpen: (isOpen: boolean) => void;
    clearPromptContinue: () => void;
    saveWorkflowGlobally: (workflow: ComfyWorkflowItem) => void;
    setChannelDefaultWorkflow: (channelId: string, category: WorkflowCategory, workflowId: string) => void;
    resetChannelWorkflowToBuiltin: (channelId: string, workflowId: string) => void;
    updateChannelSupportedModels: (channelId: string, supportedModelIds: string[]) => void;
};

const VIDEO_KEYWORDS = ["video", "sora", "veo", "kling", "wan", "hailuo", "视频", "minimax"];

export function boolConfig(value: string, fallback: boolean) {
    return value ? value === "true" : fallback;
}
const AUDIO_KEYWORDS = ["audio", "tts", "speech", "voice", "music", "sound", "音频", "语音"];
const IMAGE_KEYWORDS = ["seedream", "gpt-image", "image", "dall-e", "dalle", "imagen", "flux", "sdxl", "stable-diffusion", "midjourney", "t2i", "i2i", "inpaint", "txt2img", "img2img", "图", "turbo"];

/** Best-effort default capability for a freshly fetched model name; user can override in the channel editor. */
export function guessCapability(name: string): ModelCapability {
    const value = name.toLowerCase();
    if (VIDEO_KEYWORDS.some((keyword) => value.includes(keyword))) return "video";
    if (AUDIO_KEYWORDS.some((keyword) => value.includes(keyword))) return "audio";
    if (IMAGE_KEYWORDS.some((keyword) => value.includes(keyword))) return "image";
    return "text";
}

function findChannelModel(config: AiConfig, value: string): { channel: ModelChannel; model: ChannelModel } | null {
    const decoded = decodeChannelModel(value);
    const name = decoded?.model || value;
    const channel = decoded ? config.channels.find((item) => item.id === decoded.channelId) : config.channels.find((item) => item.models.some((model) => model.name === name));
    const model = channel?.models.find((item) => item.name === name);
    return channel && model ? { channel, model } : null;
}

export function modelCapabilityOf(config: AiConfig, value: string): ModelCapability | undefined {
    const profile = getModelProfile(value);
    if (profile?.capability) return profile.capability;
    return findChannelModel(config, value)?.model.capability;
}

function isInpaintModelName(name: string): boolean {
    const lower = name.toLowerCase();
    return lower.includes("inpaint") || name.includes("局部编辑") || name.includes("局部修改") || name.includes("局部") || name.includes("遮罩");
}

export function modelMatchesCapability(config: AiConfig, value: string, capability?: ModelCapability) {
    if (!capability) return true;
    const profile = getModelProfile(value);
    if (profile) return profile.capability === capability;
    if (capability === "image") {
        const decoded = decodeChannelModel(value);
        const name = decoded?.model || value;
        if (isInpaintModelName(name)) return false;
    }
    return modelCapabilityOf(config, value) === capability;
}

export function resolveModelForCapability(config: AiConfig, currentModel: string | undefined, capability: ModelCapability) {
    const defaultModel = capability === "image" ? config.imageModel : capability === "video" ? config.videoModel : capability === "audio" ? config.audioModel : config.textModel;
    const fallbackModel = capability === "image" ? defaultConfig.imageModel : capability === "video" ? defaultConfig.videoModel : capability === "audio" ? defaultConfig.audioModel : defaultConfig.textModel;
    if (currentModel && modelMatchesCapability(config, currentModel, capability)) return currentModel;
    if (defaultModel && modelMatchesCapability(config, defaultModel, capability)) return defaultModel;
    return fallbackModel;
}

export function selectableModelsByCapability(config: AiConfig, capability?: ModelCapability) {
    if (!capability) return config.models;
    return config.channels.flatMap((channel) =>
        channel.models
            .filter((model) => {
                if (model.capability !== capability) return false;
                if (capability === "image" && isInpaintModelName(model.name)) return false;
                return true;
            })
            .map((model) => encodeChannelModel(channel.id, model.name))
    );
}

/** Inpaint workflow options per ComfyUI channel, for the mask-edit dialog selector. */
export function inpaintModelOptions(config: AiConfig) {
    return config.channels.flatMap((channel) => {
        if (channel.apiFormat !== "comfyui") return [];
        const models = channel.models.filter((model) => model.capability === "image" && isInpaintModelName(model.name) && model.comfyuiWorkflow);
        if (models.length) return models.map((model) => ({ value: encodeChannelModel(channel.id, model.name), label: `${channel.name} · ${model.name}` }));
        if (channel.comfyuiInpaintWorkflow) {
            const fallback = channel.models.find((model) => model.capability === "image");
            return fallback ? [{ value: encodeChannelModel(channel.id, fallback.name), label: `${channel.name} · Inpaint` }] : [];
        }
        return [];
    });
}

/** The user script (if any) attached to a model; empty string means use the system default call. */
export function resolveModelScript(config: AiConfig, value: string) {
    return findChannelModel(config, value)?.model.script?.trim() || "";
}

export function isAiConfigReady(config: AiConfig, model: string) {
    if (!model.trim()) return false;
    const channel = resolveModelChannel(config, model);
    if (channel) return isChannelReady(channel);
    return config.channels.some((c) => isChannelReady(c));
}

export function isChannelReady(channel: ModelChannel) {
    return Boolean((channel.comfyuiProxyUrl || "").trim());
}

export const useConfigStore = create<ConfigStore>()(
    persist(
        (set, get) => ({
            config: defaultConfig,
            webdav: defaultWebdavSyncConfig,
            isConfigOpen: false,
            configTab: "channels",
            shouldPromptContinue: false,
            setConfig: (config) => set({ config }),
            updateConfig: (key, value) =>
                set((state) => ({
                    config: {
                        ...state.config,
                        [key]: value,
                        ...(key === "imageModel" ? { model: value as string } : {}),
                    },
                })),
            updateToolbarConfig: (patch) =>
                set((state) => {
                    const currentToolbar = state.config.toolbar || defaultToolbarConfig;
                    return {
                        config: {
                            ...state.config,
                            toolbar: {
                                ...currentToolbar,
                                ...patch,
                                bindings: {
                                    ...(currentToolbar.bindings || {}),
                                    ...(patch.bindings || {}),
                                },
                            },
                        },
                    };
                }),
            updateWebdavConfig: (key, value) =>
                set((state) => ({
                    webdav: {
                        ...state.webdav,
                        [key]: value,
                    },
                })),
            isAiConfigReady: (config, model) => isAiConfigReady(config, model),
            openConfigDialog: (shouldPromptContinue = false, configTab = "channels") => set({ isConfigOpen: true, shouldPromptContinue, configTab }),
            setConfigDialogOpen: (isConfigOpen) => set({ isConfigOpen }),
            clearPromptContinue: () => set({ shouldPromptContinue: false }),
            resetChannelWorkflowToBuiltin: (channelId: string, workflowId: string) =>
                set((state) => {
                    const channels = state.config.channels.map((channel) => {
                        if (channel.id !== channelId) return channel;
                        const defaultWorkflows = getDefaultComfyWorkflowItems(channel);
                        const targetDefault = defaultWorkflows.find((w) => w.id === workflowId || w.id.endsWith(workflowId.replace(/^[^-]+-/, "")));
                        if (!targetDefault) return channel;

                        const currentWorkflows = getChannelWorkflows(channel);
                        const nextWorkflows = currentWorkflows.map((w) => (w.id === workflowId ? targetDefault : w));
                        const updatedChannel: ModelChannel = {
                            ...channel,
                            workflows: nextWorkflows,
                        };

                        const channelField = WORKFLOW_CATEGORY_TO_CHANNEL_FIELD[targetDefault.category];
                        if (channelField) {
                            (updatedChannel as any)[channelField] = {
                                name: targetDefault.name,
                                json: targetDefault.json,
                                createdAt: 0,
                                isBuiltin: true,
                            };
                        }
                        return updatedChannel;
                    });

                    return {
                        config: {
                            ...state.config,
                            channels,
                        },
                    };
                }),
            saveWorkflowGlobally: (workflow: ComfyWorkflowItem) =>
                set((state) => {
                    const channels = state.config.channels.map((channel) => {
                        const currentWorkflows = getChannelWorkflows(channel);
                        const existsIndex = currentWorkflows.findIndex(
                            (wf) => wf.id === workflow.id || (wf.category === workflow.category && wf.name === workflow.name)
                        );
                        const updatedWorkflow: ComfyWorkflowItem = {
                            ...workflow,
                            isBuiltin: false,
                            createdAt: Date.now(),
                        };
                        let nextWorkflows: ComfyWorkflowItem[];
                        if (existsIndex >= 0) {
                            nextWorkflows = [...currentWorkflows];
                            nextWorkflows[existsIndex] = updatedWorkflow;
                        } else {
                            nextWorkflows = [...currentWorkflows, updatedWorkflow];
                        }

                        const updatedChannel: ModelChannel = {
                            ...channel,
                            workflows: nextWorkflows,
                        };

                        const channelField = WORKFLOW_CATEGORY_TO_CHANNEL_FIELD[workflow.category];
                        if (channelField) {
                            (updatedChannel as any)[channelField] = {
                                name: workflow.name,
                                json: workflow.json,
                                createdAt: Date.now(),
                                isBuiltin: false,
                            };
                        }
                        return updatedChannel;
                    });

                    return {
                        config: {
                            ...state.config,
                            channels,
                        },
                    };
                }),
            setChannelDefaultWorkflow: (channelId: string, category: WorkflowCategory, workflowId: string) =>
                set((state) => {
                    const channels = state.config.channels.map((channel) => {
                        if (channel.id !== channelId) return channel;

                        const currentWorkflows = getChannelWorkflows(channel);
                        const targetWorkflow = currentWorkflows.find(
                            (wf) => wf.id === workflowId || (wf.category === category && wf.name === workflowId)
                        );
                        if (!targetWorkflow) return channel;

                        const nextWorkflows = currentWorkflows.map((wf) => {
                            if (wf.category !== category) return wf;
                            const isSelected = wf.id === targetWorkflow.id || wf.name === targetWorkflow.name;
                            return {
                                ...wf,
                                isDefault: isSelected,
                            };
                        });

                        const updatedChannel: ModelChannel = {
                            ...channel,
                            workflows: nextWorkflows,
                        };

                        const channelField = WORKFLOW_CATEGORY_TO_CHANNEL_FIELD[category];
                        if (channelField) {
                            (updatedChannel as any)[channelField] = {
                                name: targetWorkflow.name,
                                json: targetWorkflow.json,
                                createdAt: targetWorkflow.createdAt || Date.now(),
                                isBuiltin: targetWorkflow.isBuiltin,
                            };
                        }
                        return updatedChannel;
                    });

                    return {
                        config: {
                            ...state.config,
                            channels,
                        },
                    };
                }),
            updateChannelSupportedModels: (channelId: string, supportedModelIds: string[]) =>
                set((state) => ({
                    config: {
                        ...state.config,
                        channels: state.config.channels.map((channel) =>
                            channel.id === channelId ? { ...channel, supportedModelIds } : channel
                        ),
                    },
                })),
        }),
        {
            name: CONFIG_STORE_KEY,
            version: 2,
            storage: createJSONStorage(() => localForageStorage),
            migrate: (persistedState: any, version: number) => {
                if (version < 1) {
                    return {
                        ...persistedState,
                        config: defaultConfig,
                    };
                }
                if (version < 2 && persistedState?.config) {
                    if (persistedState.config.videoSeconds === "6") {
                        persistedState.config.videoSeconds = "5";
                    }
                }
                return persistedState;
            },
            partialize: (state) => ({ config: state.config, webdav: state.webdav }),
            merge: (persisted, current) => {
                const persistedState = (persisted || {}) as Partial<ConfigStore>;
                const persistedConfig = (persistedState.config || {}) as Partial<AiConfig>;
                const persistedWebdav = (persistedState.webdav || {}) as Partial<WebdavSyncConfig>;
                const config = { ...defaultConfig, ...persistedConfig };
                if (!Array.isArray(persistedConfig.channels)) config.channels = [];
                const channels = normalizeChannels(config);
                const models = modelOptionsFromChannels(channels);
                const resolveOption = (value: string | undefined, fallback: string, capability: ModelCapability) => {
                    const normalized = normalizeModelOptionValue(value, channels);
                    if (normalized && modelMatchesCapability({ ...config, channels }, normalized, capability)) {
                        return normalized;
                    }
                    const fallbackNormalized = normalizeModelOptionValue(fallback, channels);
                    if (fallbackNormalized && modelMatchesCapability({ ...config, channels }, fallbackNormalized, capability)) {
                        return fallbackNormalized;
                    }
                    const firstMatch = channels.flatMap((c) => c.models.filter((m) => m.capability === capability).map((m) => encodeChannelModel(c.id, m.name)))[0];
                    return firstMatch || "";
                };
                const imageModel = resolveOption(config.imageModel || config.model, defaultConfig.imageModel, "image");
                const defaultToolbar = defaultToolbarConfig;
                const persistedToolbar = persistedConfig.toolbar;
                const toolbar: ToolbarConfig = {
                    ids: Array.isArray(persistedToolbar?.ids) ? persistedToolbar.ids : defaultToolbar.ids,
                    showLabels: typeof persistedToolbar?.showLabels === "boolean" ? persistedToolbar.showLabels : defaultToolbar.showLabels,
                };
                const defaultChannel = channels[0];
                const defaultUrl = getChannelBaseUrl(defaultChannel);
                const defaultToken = getChannelToken(defaultChannel);
                const activeChannelId = defaultChannel?.id || config.channelId || "builtin";
                return {
                    ...current,
                    webdav: { ...defaultWebdavSyncConfig, ...persistedWebdav },
                    config: {
                        ...config,
                        channelMode: "local",
                        channelId: activeChannelId,
                        baseUrl: defaultUrl,
                        apiKey: defaultToken,
                        apiFormat: normalizeApiFormat(config.apiFormat),
                        channels,
                        models,
                        model: imageModel,
                        imageModel,
                        videoModel: resolveOption(config.videoModel, defaultConfig.videoModel, "video"),
                        textModel: resolveOption(config.textModel || config.model, defaultConfig.textModel, "text"),
                        audioModel: normalizeModelOptionValue(config.audioModel || defaultConfig.audioModel, channels),
                        audioVoice: normalizeAudioVoiceValue(config.audioVoice || defaultConfig.audioVoice),
                        audioFormat: config.audioFormat || defaultConfig.audioFormat,
                        audioSpeed: config.audioSpeed || defaultConfig.audioSpeed,
                        audioInstructions: config.audioInstructions || "",
                        systemPrompt: config.systemPrompt || "",
                        reasoningEffort: config.reasoningEffort || "auto",
                        videoSeconds: !config.videoSeconds || config.videoSeconds === "6" ? "5" : config.videoSeconds,
                        videoMode: config.videoMode || "omni",
                        vquality: config.vquality || "720",
                        videoGenerateAudio: config.videoGenerateAudio || "true",
                        videoWatermark: config.videoWatermark || "false",
                        canvasImageCount: config.canvasImageCount || "1",
                        toolbar,
                    },
                };
            },
        },
    ),
);

export function useEffectiveConfig() {
    const config = useConfigStore((state) => state.config);
    return useMemo(() => ({ ...config, channelMode: "local" as const }), [config]);
}

/** Normalize a mixed list of raw model names or model objects into deduped ChannelModel entries. */
export function normalizeChannelModels(models: Array<string | ChannelModel> | undefined): ChannelModel[] {
    const seen = new Set<string>();
    const result: ChannelModel[] = [];
    for (const item of models || []) {
        const name = (typeof item === "string" ? item : item?.name || "").trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const capability = typeof item === "string" ? guessCapability(name) : item.capability || guessCapability(name);
        const script = typeof item === "string" ? undefined : item.script?.trim() || undefined;
        const comfyuiWorkflow = typeof item === "string" ? undefined : item.comfyuiWorkflow;
        result.push({ name, capability, script, comfyuiWorkflow });
    }
    return result;
}

/** Local channel default models (uses local workflows with pruned/fp8 weights). */
export function isCloudChannel(channel?: Partial<ModelChannel> | null): boolean {
    if (!channel) return false;
    return channel.id === "cloud" || Boolean(channel.name && channel.name.includes("云端"));
}

export function createBuiltinModelChannel(overrides?: Partial<ModelChannel>): ModelChannel {
    return createModelChannel({
        id: "builtin",
        name: "系统内置 ComfyUI",
        comfyuiProxyUrl: "http://127.0.0.1:8188",
        ...overrides,
    });
}

export function createLocalModelChannel(overrides?: Partial<ModelChannel>): ModelChannel {
    return createBuiltinModelChannel(overrides);
}

export function createCloudModelChannel(overrides?: Partial<ModelChannel>): ModelChannel {
    return createModelChannel({
        id: "cloud",
        name: "云端 ComfyUI",
        comfyuiProxyUrl: "",
        ...overrides,
    });
}

function mergeBuiltinWorkflows(existingWorkflows: ComfyWorkflowItem[] | undefined, defaultWorkflows: ComfyWorkflowItem[]): ComfyWorkflowItem[] {
    if (!Array.isArray(existingWorkflows) || existingWorkflows.length === 0) {
        return defaultWorkflows;
    }
    const result = [...existingWorkflows];
    for (const defWf of defaultWorkflows) {
        const exists = result.some((wf) => wf.id === defWf.id || (wf.category === defWf.category && wf.name === defWf.name));
        if (!exists) {
            result.push(defWf);
        }
    }
    return result;
}

/**
 * 内置视频模型支持清单演进（与 mergeBuiltinWorkflows 同构）：
 * 仅当主机清单看上去来自旧版默认值——包含全部旧默认视频模型、且包含至少一个非视频内置模型——
 * 才把新增的内置视频模型补到末尾；显式裁剪的视频子集与空数组不被污染。
 */
function mergeBuiltinSupportedModelIds(existing: string[] | undefined): string[] {
    if (!Array.isArray(existing) || existing.length === 0) {
        return Array.isArray(existing) ? existing : [];
    }
    const isLegacyDefaultDerived =
        LEGACY_DEFAULT_SUPPORTED_VIDEO_MODEL_IDS.every((id) => existing.includes(id)) &&
        existing.some((id) => DEFAULT_SUPPORTED_IMAGE_MODEL_IDS.includes(id) || id.startsWith("image-") || id.startsWith("text-") || id.startsWith("audio-"));
    if (!isLegacyDefaultDerived) return existing;

    const result = [...existing];
    for (const id of DEFAULT_SUPPORTED_VIDEO_MODEL_IDS) {
        if (!result.includes(id)) result.push(id);
    }
    return result;
}

export function getChannelBaseUrl(channel?: Partial<ModelChannel> | null): string {
    const raw = (channel?.comfyuiProxyUrl || channel?.baseUrl || "http://127.0.0.1:8188").trim();
    return raw.replace(/\/+$/, "");
}

export function getChannelToken(channel?: Partial<ModelChannel> | null): string {
    return (channel?.comfyuiProxyToken !== undefined ? channel.comfyuiProxyToken : channel?.apiKey || "").trim();
}

export function createModelChannel(channel?: Partial<ModelChannel>, options?: { preprovisionComfyuiModels?: boolean }): ModelChannel {
    const isCloud = isCloudChannel(channel);
    const rawUrl = (channel?.comfyuiProxyUrl !== undefined
        ? channel.comfyuiProxyUrl
        : channel?.baseUrl !== undefined
          ? channel.baseUrl
          : isCloud
            ? ""
            : "http://127.0.0.1:8188").trim().replace(/\/+$/, "");
    const rawToken = (channel?.comfyuiProxyToken !== undefined ? channel.comfyuiProxyToken : channel?.apiKey !== undefined ? channel.apiKey : "").trim();
    const workflows = getDefaultComfyuiWorkflows(channel);
    const defaultWorkflowItems = getDefaultComfyWorkflowItems(channel);
    const defaultModels = COMFYUI_BUILTIN_DEFAULT_MODELS;
    const models = normalizeChannelModels(channel?.models);
    const result: ModelChannel = {
        id: channel?.id?.trim() || nanoid(),
        name: channel?.name?.trim() || (isCloud ? "云端 ComfyUI" : "系统内置 ComfyUI"),
        baseUrl: rawUrl,
        apiKey: rawToken,
        apiFormat: "comfyui",
        models: models.length ? models : options?.preprovisionComfyuiModels !== false ? [...defaultModels] : [],
        comfyuiProxyUrl: rawUrl,
        comfyuiProxyToken: rawToken,
        supportedModelIds: channel?.supportedModelIds !== undefined
            ? mergeBuiltinSupportedModelIds(channel.supportedModelIds)
            : [...DEFAULT_SUPPORTED_MODEL_IDS],
        workflows: mergeBuiltinWorkflows(channel?.workflows, defaultWorkflowItems),
        tools: channel?.tools || {
            faceRefine: channel?.comfyuiFaceRefineWorkflow || workflows.faceRefine,
            depthVideo: channel?.comfyuiDepthVideoWorkflow || workflows.depthVideo,
            maskEdit: workflows.i2i,
            inpaint: workflows.inpaint,
        },
        comfyuiT2iWorkflow: channel?.comfyuiT2iWorkflow !== undefined ? channel.comfyuiT2iWorkflow : workflows.t2i,
        comfyuiI2iWorkflow: channel?.comfyuiI2iWorkflow !== undefined ? channel.comfyuiI2iWorkflow : workflows.i2i,
        comfyuiInpaintWorkflow: channel?.comfyuiInpaintWorkflow !== undefined ? channel.comfyuiInpaintWorkflow : workflows.inpaint,
        comfyuiTextWorkflow: channel?.comfyuiTextWorkflow !== undefined ? channel.comfyuiTextWorkflow : workflows.text,
        comfyuiVideoWorkflow: channel?.comfyuiVideoWorkflow !== undefined ? channel.comfyuiVideoWorkflow : workflows.video,
        comfyuiFrameVideoWorkflow: channel?.comfyuiFrameVideoWorkflow !== undefined ? channel.comfyuiFrameVideoWorkflow : workflows.frameVideo,
        comfyuiAudioWorkflow: channel?.comfyuiAudioWorkflow !== undefined ? channel.comfyuiAudioWorkflow : workflows.audio,
        comfyuiFaceRefineWorkflow: channel?.comfyuiFaceRefineWorkflow !== undefined ? channel.comfyuiFaceRefineWorkflow : workflows.faceRefine,
        comfyuiDepthVideoWorkflow: channel?.comfyuiDepthVideoWorkflow !== undefined ? channel.comfyuiDepthVideoWorkflow : workflows.depthVideo,
    };
    return result;
}

export function getChannelWorkflows(channel?: ModelChannel | null, category?: WorkflowCategory | WorkflowCategory[]): ComfyWorkflowItem[] {
    if (!channel) return [];
    const list = Array.isArray(channel.workflows) && channel.workflows.length > 0 ? channel.workflows : getDefaultComfyWorkflowItems(channel);
    if (!category) return list;
    if (Array.isArray(category)) {
        return list.filter((wf) => category.includes(wf.category));
    }
    return list.filter((wf) => wf.category === category);
}

export { getDefaultComfyWorkflowItems } from "@/services/api/comfyui-default-workflows";

export function getDefaultWorkflow(channel?: ModelChannel | null, category?: WorkflowCategory | WorkflowCategory[]): ComfyWorkflowItem | undefined {
    const list = getChannelWorkflows(channel, category);
    const item = list.find((wf) => wf.isDefault) || list[0];
    if (item) return item;
    if (category) {
        const defaults = getDefaultComfyWorkflowItems(channel);
        if (Array.isArray(category)) {
            return defaults.find((wf) => category.includes(wf.category));
        }
        return defaults.find((wf) => wf.category === category);
    }
    return undefined;
}

export function findWorkflow(config: AiConfig, channelId?: string, workflowId?: string, category?: WorkflowCategory | WorkflowCategory[]): ComfyWorkflowItem | undefined {
    const channel = channelId ? config.channels.find((c) => c.id === channelId) : config.channels[0];
    if (!channel) return undefined;
    const list = getChannelWorkflows(channel, category);
    if (workflowId) {
        const found = list.find((wf) => wf.id === workflowId);
        if (found) return found;
        const defaultFallback = getDefaultComfyWorkflowItems(channel).find((wf) => wf.id === workflowId);
        if (defaultFallback) return defaultFallback;
    }
    if (category) {
        return getDefaultWorkflow(channel, category);
    }
    return list[0];
}

export function encodeChannelModel(channelId: string, model: string) {
    return `${channelId}${CHANNEL_MODEL_SEPARATOR}${model.trim()}`;
}

export function isChannelModelValue(value?: string | null) {
    if (!value || typeof value !== "string") return false;
    return value.includes(CHANNEL_MODEL_SEPARATOR);
}

export function decodeChannelModel(value?: string | null) {
    if (!value || typeof value !== "string") return null;
    const index = value.indexOf(CHANNEL_MODEL_SEPARATOR);
    if (index < 0) return null;
    return { channelId: value.slice(0, index), model: value.slice(index + CHANNEL_MODEL_SEPARATOR.length) };
}

export function modelOptionName(value?: string | null) {
    if (!value || typeof value !== "string") return "";
    return decodeChannelModel(value)?.model || value;
}

export function modelOptionLabel(config: AiConfig, value: string) {
    const decoded = decodeChannelModel(value);
    if (!decoded) return value;
    const channel = config.channels.find((item) => item.id === decoded.channelId);
    return channel ? `${decoded.model}（${channel.name}）` : decoded.model;
}

export function modelOptionsFromChannels(channels: ModelChannel[]) {
    return uniqueModelOptions(channels.flatMap((channel) => channel.models.map((model) => encodeChannelModel(channel.id, model.name))));
}

export function normalizeModelOptionValue(value: string | undefined, channels: ModelChannel[]) {
    const model = (value || "").trim();
    if (!model) return "";
    const decoded = decodeChannelModel(model);
    if (decoded) {
        const channel = channels.find((item) => item.id === decoded.channelId);
        return channel && channel.models.some((item) => item.name === decoded.model) ? model : "";
    }
    const channel = channels.find((item) => item.models.some((entry) => entry.name === model)) || channels[0];
    return channel && channel.models.some((item) => item.name === model) ? encodeChannelModel(channel.id, model) : model;
}

export function resolveModelChannel(config: AiConfig, value?: string) {
    const decoded = value ? decodeChannelModel(value) : null;
    if (decoded) {
        const matched = config.channels.find((channel) => channel.id === decoded.channelId);
        if (matched) return matched;
    }
    if (config.channelId) {
        const matched = config.channels.find((channel) => channel.id === config.channelId);
        if (matched) return matched;
    }
    const model = decoded?.model || value || config.model || config.imageModel || "";
    const cap = guessCapability(model);
    const preferredCand = cap === "video" ? config.videoModel : cap === "text" ? config.textModel : cap === "audio" ? config.audioModel : config.imageModel;
    const modelCandidates = [preferredCand, config.model, config.videoModel, config.imageModel, config.textModel, config.audioModel].filter(Boolean) as string[];
    for (const cand of modelCandidates) {
        if (!cand) continue;
        const candDecoded = decodeChannelModel(cand);
        if (candDecoded && (!value || candDecoded.model === value)) {
            const matched = config.channels.find((channel) => channel.id === candDecoded.channelId);
            if (matched) return matched;
        }
    }
    const matched = config.channels.find((channel) => channel.models.some((item) => item.name === model));
    return matched || config.channels[0] || createBuiltinModelChannel({ models: config.models.map(modelOptionName).map((name) => ({ name, capability: guessCapability(name) })) });
}

export function resolveModelRequestConfig(config: AiConfig, value: string) {
    const channel = resolveModelChannel(config, value);
    return {
        ...config,
        model: modelOptionName(value || config.model),
        baseUrl: getChannelBaseUrl(channel),
        apiKey: getChannelToken(channel),
        apiFormat: channel.apiFormat,
    };
}

function normalizeChannels(config: AiConfig) {
    const persistedChannels = Array.isArray(config.channels) ? config.channels : [];
    const channels = persistedChannels.map((channel, index) => {
        const isCloud = isCloudChannel(channel);
        const defaultId = channel.id || (isCloud ? "cloud" : index === 0 ? "builtin" : `channel-${index + 1}`);
        const defaultName = channel.name || (defaultId === "cloud" ? "云端 ComfyUI" : defaultId === "builtin" ? "系统内置 ComfyUI" : defaultId === "local" ? "本地 ComfyUI" : i18n.t("config.channels.indexedName", { index: index + 1 }));
        return createModelChannel(
            {
                ...channel,
                id: defaultId,
                name: defaultName,
                models: normalizeChannelModels(channel.models),
            },
            { preprovisionComfyuiModels: false },
        );
    });
    if (!channels.length) {
        channels.push(createBuiltinModelChannel());
    }
    return channels;
}

export function defaultBaseUrlForApiFormat(_apiFormat?: ApiCallFormat) {
    return "";
}

export function normalizeApiFormat(_apiFormat?: unknown): ApiCallFormat {
    return "comfyui";
}

function uniqueModelOptions(models: string[]) {
    return Array.from(new Set((models || []).map((model) => model.trim()).filter(Boolean)));
}

export function buildApiUrl(baseUrl: string, path: string) {
    const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, "");
    const lowerBaseUrl = normalizedBaseUrl.toLowerCase();
    const apiBaseUrl = lowerBaseUrl.endsWith("/v1") ? normalizedBaseUrl : `${normalizedBaseUrl}/v1`;
    return `${apiBaseUrl}${path}`;
}
