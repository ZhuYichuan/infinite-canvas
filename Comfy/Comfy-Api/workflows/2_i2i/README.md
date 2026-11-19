# 2. 图生图工作流目录 (Image to Image)

本目录收录系统内置的主力图生图与多图参考工作流，支持提示词引导下的垫图生成、多图特征融合、风格迁移与一致性角色重塑。

> [!NOTE]
> 原收录于本目录的 **Flux2.Dev 图生图工作流** 已统一归入系统工具类工作流目录，详见：[`../tools/MaskEdit/README.md`](../tools/MaskEdit/README.md)。

---

## 包含工作流清单

| 工作流名称 | 对应文件 | 核心模型 | 采样步数 | 核心特性 |
| :--- | :--- | :--- | :---: | :--- |
| **Qwen-Image-2.1 多图参考** | [`qwen_image_21_api.json`](./qwen_image_21_api.json) | `Qwen-Image-2.1` (BF16) | 25 步 | 支持最多 10 张参考图输入、Qwen3-VL 8B 视觉特征提取、无参考图时自动平滑回退纯文生图 |

可视化工程文件：
- [`qwen_image_21_workflow.json`](./qwen_image_21_workflow.json)：ComfyUI 可视化拖拽查看编辑图

---

## 核心模型：Qwen-Image-2.1 (多图超大容量版)

- **模型名称**: `Qwen-Image-2.1`
- **适用场景**: 复杂多角色、多道具或多风格的综合参考生图，最大容量支持 10 张图片联合垫图。
- **工作流文件**: [`qwen_image_21_api.json`](./qwen_image_21_api.json)
- **必要权重文件（存放在 ComfyUI `models/` 目录）**:
  - `diffusion_models/qwen_image_2.1_bf16.safetensors`（UNet 主干扩散模型）
  - `clip/qwen3vl_8b_bf16.safetensors`（Qwen3-VL 8B 多模态视觉语言大模型）
  - `vae/qwen_image_2.1_vae_bf16.safetensors`（专用 VAE 潜空间编解码器）
- **核心技术特点**:
  1. **最多 10 张参考图插槽**：显式提供 `ref_image_01` 至 `ref_image_10` 插槽，经 `TextEncodeQwenImage21` 节点多通道注入；
  2. **智能自适应剪枝**：当用户在画布上仅连接 1~9 张图片时，未连满的参考图节点及其级联输入会在任务提交时自动剪除并清理，保证 ComfyUI 安全执行；
  3. **零图自动回退文生图**：当画布完全没有连线参考图时，节点直接退化为纯文生图执行，无需额外切换工作流；
  4. **标准槽位**：动态绑定 `prompt`、`seed`、`width`、`height`、`ref_image_01` ~ `ref_image_10`，输出槽位为标准 `output_image`。
