# Flux2.Dev 图生图与多图参考工作流 (MaskEdit / StyleTransfer)

本工作流为系统内置的基于 **Flux2.Dev** Flow Matching 架构的高精度多图参考、风格迁移与图生图流水线，收录于工具类工作流目录中。支持纯前端浏览器直连自建 ComfyUI 原生 API 运行。

---

## 包含文件

- [API 格式工作流（画布直连执行）](./flux2_dev_i2i_api.json)
- [UI 可视化工作流（ComfyUI 导入查看编辑）](./flux2_dev_i2i_workflow.json)

---

## 模型信息

- **模型名称**: `Flux2.Dev` (FP8 Mixed + Turbo LoRA)
- **模型架构**: 12B 参数 Flow Matching 整流扩散模型 + Mistral-3 Small 文本/多模态编码器
- **适用场景**:
  - 提示词控制图生图、参考图特征融合与艺术风格强迁移
  - 角色外观一致性重塑与多图垫图推演
  - 作为画布节点工具或独立工具卡片执行图像高级增强与参考编辑

### 必要权重文件（存放在 ComfyUI `models/` 目录）

| 模型类别 | 推荐权重文件路径 | 说明与作用 |
| :--- | :--- | :--- |
| **Diffusion Model** | `models/diffusion_models/flux2_dev_fp8mixed.safetensors` | Flux2.Dev 主干扩散模型 (FP8 显存优化版) |
| **LoRA** | `models/loras/Flux2TurboComfyv2.safetensors` | Turbo 加速 LoRA (实现 8~16 步高质量出图) |
| **Text Encoder** | `models/text_encoders/mistral_3_small_flux2_fp8.safetensors` | Mistral-3 Small 文本编码器 |
| **VAE** | `models/vae/flux2-vae.safetensors` | Flux2 专用潜空间编解码器 |

> **显存建议**：
> Flow Matching 架构质感优异，推荐 16GB ~ 24GB 显存显卡（如 RTX 3090 / 4090）。若显存较小，可在 ComfyUI 启动脚本中添加 `--lowvram` 参数。

---

## 槽位词汇表与输入/输出绑定规范

本工作流完全遵循系统的标准槽位探测与绑定规则：

| 槽位名称 | 节点标题 (`_meta.title`) | 节点类型 (`class_type`) | 说明 |
| :--- | :--- | :--- | :--- |
| **正向提示词** | `prompt` | `PrimitiveStringMultiline` | 用户输入的画面描述与风格修饰词 |
| **随机种子** | `seed` | `PrimitiveInt` | 随机采样种子 |
| **输出宽度** | `width` | `PrimitiveInt` | 目标生成宽度 (px) |
| **输出高度** | `height` | `PrimitiveInt` | 目标生成高度 (px) |
| **参考图 01** | `ref_image_01` | `LoadImage` | 主参考图片输入（必填或连线提供） |
| **参考图 02** | `ref_image_02` | `LoadImage` | 次参考图片/风格参考图片输入 |
| **主输出图像** | `output_image` | `SaveImage` | 生成产物输出，直推回画布节点展示 |

---

## 核心技术特点

1. **双参考图通道融合**：提供 `ref_image_01` 与 `ref_image_02` 独立端口，支持双图特征交叉编码与风格混合。
2. **极速 Turbo 采样**：通过内置的 `LoraLoaderModelOnly` 动态挂载 `Flux2TurboComfyv2`，将原生 Flux 50 步采样收敛至 8~16 步，出图速度提升 3 倍以上。
3. **原生 VAE 编解码**：使用专用 `flux2-vae.safetensors` 保障色彩深度与微结构纹理真实。
