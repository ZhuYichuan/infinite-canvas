export interface WorkflowReferencesConfig {
    promptMaxChars?: number;
    minImages?: number;
    maxImages?: number;
    maskSupported?: boolean;
    minVideos?: number;
    maxVideos?: number;
    minAudios?: number;
    maxAudios?: number;
}

export interface WorkflowSizeConfig {
    parameter: "size" | "aspect_ratio";
    values: string[];
    default: string;
    allowCustom: boolean;
}

export interface WorkflowDurationConfig {
    selection: "range" | "enum";
    min?: number;
    max?: number;
    step?: number;
    tags?: number[];
    default: number;
}

export interface TextCapabilityConfig {
    maxLength?: {
        default: number;
        options: number[];
    };
    thinkingSupported?: boolean;
    temperatureRange?: {
        min: number;
        max: number;
        default: number;
        step: number;
    };
}

export interface WorkflowCapabilityConfig {
    version: 1;
    references: WorkflowReferencesConfig;
    size?: WorkflowSizeConfig;
    duration?: WorkflowDurationConfig;
    textConfig?: TextCapabilityConfig;
    features?: Record<string, { supported: boolean; default?: boolean }>;
}

export type ModelCapabilityType = "image" | "video" | "audio" | "text";

export type ModelCategoryType =
    | "omniVideo"
    | "frameVideo"
    | "t2i"
    | "i2i"
    | "inpaint"
    | "text"
    | "audio"
    | "faceRefine"
    | "depthVideo"
    | "superResolve"
    | "angle"
    | "upscale";

export interface ModelSupportedTools {
    faceRefine?: boolean;
    depthVideo?: boolean;
    maskEdit?: boolean;
    reversePrompt?: boolean;
    [key: string]: boolean | undefined;
}

export interface ModelMentionFormat {
    image?: string;
    video?: string;
    audio?: string;
}

export interface BaseModelProfile {
    id: string;
    name: string;
    shortName?: string;
    capability: ModelCapabilityType;
    category: ModelCategoryType;
    tool?: boolean;
    steps?: number;
    capabilityConfig: WorkflowCapabilityConfig;
    description?: string;
    supportedTools?: ModelSupportedTools;
    durationOffset?: number;
    mentionFormat?: ModelMentionFormat;
}

export interface ComfyuiModelProfile extends BaseModelProfile {
    protocol: "comfyui";
    workflowId?: string;
    slotMapping: Record<string, string>;
}

/**
 * 驱动扩展协议描述符 (预留本地/私有 REST 推理协议适配接口，禁止引入外部商业闭源模型)
 */
export interface RestApiModelProfile extends BaseModelProfile {
    protocol: "http_rest";
    endpoint: string;
    method?: "POST" | "GET";
    fieldMapping: Record<string, string>;
    headers?: Record<string, string>;
}

export type WorkflowModelProfile = ComfyuiModelProfile | RestApiModelProfile;
