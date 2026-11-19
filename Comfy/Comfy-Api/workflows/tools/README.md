# 系统内置 ComfyUI 工具类工作流矩阵 (Tools Workflows)

本目录收录系统内置的**工具类与辅助增强工作流**。

在无限画布架构中，工作流被划分为两层：
1. **基础生成工作流 (Core Generative Workflows)**：对应画布主节点类型（文生图、图生图、局部重绘、文本、全能视频、首尾帧视频、音乐），提供端到端的媒体直接生成。
2. **工具增强工作流 (Tool Augmentation Workflows)**：挂载在特定节点工具栏（如视频人脸精修、深度视频提取）或作为专用预设卡片运作，专注于对已有媒体进行空间、时序、特征或局部的深加工。

---

## 工具类工作流清单

| 工具分类 | 所在子目录 | 工作流名称 | 核心驱动模型 | 适用场景与技术特点 |
| :--- | :--- | :--- | :--- | :--- |
| **视频深度估计** | [`DepthVideo/`](./DepthVideo/) | ReShot 深度视频提取 | `Video Depth Anything Small` | 「复制走位与运镜，不复制演员与画风」：单目时序连续深度灰度视频提取，用于剥离演员生成纯动作与运镜参考。 |
| **视频人脸精修** | [`H3FaceRefine/`](./H3FaceRefine/) | MiniMax H3 视频人脸追踪精修 | `MiniMax H3 ref2va` + Turbo LoRA + YOLO | 针对生成视频远景小脸崩坏与微表情失真，基于 YOLO 时序追踪裁剪、按帧像素尺寸动态去噪与原生口型音频锁无缝修复。 |
| **图像参考/风格编辑** | [`MaskEdit/`](./MaskEdit/) | Flux2.Dev 图生图与多图参考 | `Flux2.Dev` (FP8 + Turbo LoRA) | Flow Matching 顶级质感，双参考图通道融合，8~16 步极速出图，用于多图特征融合与一致性角色重塑。 |

---

## 目录结构

```text
tools/
├── README.md                      # 本工具工作流总览文档
├── DepthVideo/                    # 1. 视频深度估计提取工具
│   ├── README.md                  # 深度视频说明、权重与插件指引
│   ├── depth_video_api.json       # API 格式工作流 (画布直连)
│   └── depth_video_workflow.json  # UI 可视化工程
├── H3FaceRefine/                  # 2. 视频人脸追踪精修工具
│   ├── README.md                  # 人脸精修说明、权重与插件指引
│   ├── H3_Face_Refine_Auto_Select_Api.json
│   └── H3_Face_Refine_Auto_Select_workflow.json
└── MaskEdit/                      # 3. 图像风格/多图参考编辑工具
    ├── README.md                  # 风格编辑说明、权重与插槽契约
    ├── flux2_dev_i2i_api.json
    └── flux2_dev_i2i_workflow.json
```

---

## 系统集成与调用机制

1. **前端源码对应路径**：
   工具类 API 工作流在前端项目中统一收敛于 `web/src/assets/workflows/tools/`，由 `comfyui-default-workflows.ts` 静态导入并注入系统默认渠道配置。
2. **下载与测试资源**：
   UI 可视化工作流与 API 副本同步镜像至 `web/public/workflows/`，供系统前端「使用指南」页面直接向用户提供一键下载。
3. **槽位命名规范**：
   工具工作流严格遵守标准槽位规范（如 `prompt`, `seed`, `ref_video_01`, `ref_image_01`..`09`, `output` 等），杜绝硬编码节点类型。
