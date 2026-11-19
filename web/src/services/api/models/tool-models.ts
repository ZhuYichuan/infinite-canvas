import type { WorkflowModelProfile } from "./types";

/**
 * 1. MiniMax H3 人脸追踪精修工具 (Face Refine)
 * 专用于修复视频远景人物脸部微表情或轻度崩坏，支持最多 9 张角色参考图与原视频局部重绘
 */
export const videoH3FaceRefineProfile: WorkflowModelProfile = {
    id: "video-h3-face-refine",
    name: "MiniMax H3 人脸修复",
    shortName: "H3 人脸修复",
    capability: "video",
    category: "faceRefine",
    protocol: "comfyui",
    tool: true,
    steps: 8,
    capabilityConfig: {
        version: 1,
        references: {
            promptMaxChars: 20000,
            minImages: 0,
            maxImages: 9,
            maskSupported: false,
            minVideos: 1,
            maxVideos: 1,
            minAudios: 0,
            maxAudios: 0,
        },
    },
    slotMapping: {
        prompt: "prompt",
        images: "ref_image_01..09",
        video: "ref_video_01",
        output: "output_video",
    },
    mentionFormat: {
        image: "<Picture {index}>",
        video: "<Video {index}>",
    },
    description: "MiniMax H3 视频人脸/小脸追踪精修工作流，支持最多 9 张角色参考图与原视频局部脸部增强。",
};

/**
 * 2. ReShot 单目深度视频提取工具 (Depth Video)
 * 专用于从原视频提取时序连续深度图（近白远黑），用于走位与景深控制
 */
export const videoDepthReshotProfile: WorkflowModelProfile = {
    id: "video-depth-reshot",
    name: "ReShot 深度视频提取",
    shortName: "ReShot 深度",
    capability: "video",
    category: "depthVideo",
    protocol: "comfyui",
    tool: true,
    capabilityConfig: {
        version: 1,
        references: {
            promptMaxChars: 20000,
            minImages: 0,
            maxImages: 0,
            maskSupported: false,
            minVideos: 1,
            maxVideos: 1,
            minAudios: 0,
            maxAudios: 0,
        },
    },
    slotMapping: {
        video: "ref_video_01",
        output: "output_video",
    },
    mentionFormat: {
        video: "<Video {index}>",
    },
    description: "ReShot 单目视频时序连续深度估计工作流，用于剥离演员与画风生成走位参考。",
};

export const BUILTIN_VIDEO_TOOL_WORKFLOW_MODELS: WorkflowModelProfile[] = [
    videoH3FaceRefineProfile,
    videoDepthReshotProfile,
];
