import { App, Button, Form, Input, Modal, Progress, Select, Tabs, Tag } from "antd";
import type { TFunction } from "i18next";
import { Cloud, Download, Pencil, Plus, RefreshCw, Trash2, Upload, Wifi } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

import { ModelPicker } from "@/components/model-picker";
import { ChannelEditorDrawer } from "@/components/layout/channel-editor-drawer";
import { ComfyuiWorkflowEditor } from "@/components/layout/comfyui-workflow-editor";
import { ConfigPromptSources } from "@/components/layout/config-prompt-sources";
import { ConfigLocalStorage } from "@/components/layout/config-local-storage";
import { ConfigToolbar } from "@/components/layout/config-toolbar";
import type { AppLocale } from "@/i18n";
import { exportAppConfig, importAppConfig } from "@/services/config-file";
import { syncAppDataToWebdav, type AppSyncDomainKey, type AppSyncProgressEvent } from "@/services/app-sync";
import { testWebdavConnection, WEBDAV_MANIFEST_FILE_NAME } from "@/services/webdav-sync";
import { getDefaultComfyuiWorkflows } from "@/services/api/comfyui-default-workflows";
import { audioFormatOptions, audioVoiceOptions, normalizeAudioSpeedValue } from "@/lib/audio-generation";
import { createModelChannel, encodeChannelModel, getDefaultWorkflow, isChannelReady, modelOptionsFromChannels, normalizeModelOptionValue, selectableModelsByCapability, useConfigStore, type AiConfig, type ApiCallFormat, type ComfyuiWorkflow, type ConfigTabKey, type ModelCapability, type ModelChannel } from "@/stores/use-config-store";

type ModelGroup = {
    capability: ModelCapability;
    modelKey: "imageModel" | "videoModel" | "textModel" | "audioModel";
    labelKey: string;
};

type WebdavDomainProgress = {
    stage: string;
    current?: number;
    total?: number;
    status?: "active" | "success" | "exception";
};

const modelGroups: ModelGroup[] = [
    { capability: "image", modelKey: "imageModel", labelKey: "config.preferences.defaultImageModel" },
    { capability: "video", modelKey: "videoModel", labelKey: "config.preferences.defaultVideoModel" },
    { capability: "text", modelKey: "textModel", labelKey: "config.preferences.defaultTextModel" },
    { capability: "audio", modelKey: "audioModel", labelKey: "config.preferences.defaultAudioModel" },
];

const webdavDomainKeys: AppSyncDomainKey[] = ["canvas", "assets", "image-workbench", "video-workbench"];
function createWebdavDomainProgress(): Record<AppSyncDomainKey, WebdavDomainProgress> {
    return webdavDomainKeys.reduce(
        (progress, key) => ({
            ...progress,
            [key]: { stage: "等待同步" },
        }),
        {} as Record<AppSyncDomainKey, WebdavDomainProgress>,
    );
}

export function AppConfigPanel({ showDoneButton = false, initialTab = "channels" }: { showDoneButton?: boolean; initialTab?: ConfigTabKey }) {
    const { message } = App.useApp();
    const { i18n, t } = useTranslation();
    const configInputRef = useRef<HTMLInputElement>(null);
    const [activeTab, setActiveTab] = useState<ConfigTabKey>(initialTab);
    const [editingChannelId, setEditingChannelId] = useState("");
    const [draftChannel, setDraftChannel] = useState<ModelChannel | null>(null);
    const [testingWebdav, setTestingWebdav] = useState(false);
    const [syncingWebdav, setSyncingWebdav] = useState(false);
    const [webdavSyncStatus, setWebdavSyncStatus] = useState("");
    const [webdavDomainProgress, setWebdavDomainProgress] = useState(createWebdavDomainProgress);
    const config = useConfigStore((state) => state.config);
    const webdav = useConfigStore((state) => state.webdav);
    const setConfig = useConfigStore((state) => state.setConfig);
    const updateConfig = useConfigStore((state) => state.updateConfig);
    const updateWebdavConfig = useConfigStore((state) => state.updateWebdavConfig);
    const shouldPromptContinue = useConfigStore((state) => state.shouldPromptContinue);
    const setConfigDialogOpen = useConfigStore((state) => state.setConfigDialogOpen);
    const clearPromptContinue = useConfigStore((state) => state.clearPromptContinue);
    const webdavReady = Boolean(webdav.url.trim());
    const editingChannel = draftChannel || config.channels.find((channel) => channel.id === editingChannelId) || null;
    const locale = i18n.resolvedLanguage as AppLocale;
    useEffect(() => setActiveTab(initialTab), [initialTab]);

    const saveConfig = (nextConfig: AiConfig) => {
        setConfig(nextConfig);
    };

    const finishConfig = () => {
        const ready = config.channels.some((channel) => isChannelReady(channel));
        setConfigDialogOpen(false);
        if (!ready) return;
        message.success(t(shouldPromptContinue ? "config.savedContinue" : "config.saved"));
        clearPromptContinue();
    };

    const loadConfigFile = async (file: File) => {
        try {
            await importAppConfig(file);
            message.success(t("config.imported"));
        } catch (error) {
            message.error(error instanceof Error ? error.message : t("config.importFailed"));
        } finally {
            if (configInputRef.current) configInputRef.current.value = "";
        }
    };

    const updateChannels = (channels: ModelChannel[], changed?: ModelChannel) => saveConfig(withChannels(config, channels, changed));

    const addChannel = () => {
        const channel = createModelChannel({ name: t("config.channels.numberedName", { count: config.channels.length + 1 }) });
        // 仅打开编辑抽屉的草稿，不写入渠道列表；点「保存」时才真正新增
        setDraftChannel(channel);
        setEditingChannelId(channel.id);
    };

    const deleteChannel = (id: string) => {
        if (config.channels.length <= 1) {
            message.warning(t("config.channels.keepOne"));
            return;
        }
        updateChannels(config.channels.filter((channel) => channel.id !== id));
    };

    const saveChannel = (channel: ModelChannel) => {
        const exists = config.channels.some((item) => item.id === channel.id);
        const channels = exists
            ? config.channels.map((item) => (item.id === channel.id ? channel : item))
            : [...config.channels, channel];
        updateChannels(channels, channel);
        setDraftChannel(null);
    };

    const closeChannelEditor = () => {
        setDraftChannel(null);
        setEditingChannelId("");
    };

    const setDefaultChannel = (id: string) => {
        const target = config.channels.find((c) => c.id === id);
        if (!target) return;
        const reordered = [target, ...config.channels.filter((c) => c.id !== id)];
        const nextConfig = withChannels(config, reordered, target);
        const targetUrl = (target.comfyuiProxyUrl || target.baseUrl || "").trim().replace(/\/+$/, "");
        const targetToken = (target.comfyuiProxyToken !== undefined ? target.comfyuiProxyToken : target.apiKey || "").trim();
        const t2i = target.models.find((m) => m.name === "ComfyUI T2I" || m.capability === "image");
        const video = target.models.find((m) => m.name === "ComfyUI Video" || m.capability === "video");
        const text = target.models.find((m) => m.name === "ComfyUI LLM" || m.capability === "text");
        saveConfig({
            ...nextConfig,
            channelId: target.id,
            baseUrl: targetUrl || nextConfig.baseUrl,
            apiKey: targetToken || nextConfig.apiKey,
            ...(t2i ? { model: encodeChannelModel(target.id, t2i.name), imageModel: encodeChannelModel(target.id, t2i.name) } : {}),
            ...(video ? { videoModel: encodeChannelModel(target.id, video.name) } : {}),
            ...(text ? { textModel: encodeChannelModel(target.id, text.name) } : {}),
        });
        message.success(t("config.channels.defaultSetSuccess"));
    };

    const testWebdav = async () => {
        if (!webdavReady) {
            message.error(t("config.webdav.missingUrl"));
            return;
        }
        setTestingWebdav(true);
        try {
            await testWebdavConnection(webdav);
            message.success(t("config.webdav.available"));
        } catch (error) {
            message.error(error instanceof Error ? error.message : t("config.webdav.testFailed"));
        } finally {
            setTestingWebdav(false);
        }
    };

    const updateWebdavProgress = (event: AppSyncProgressEvent) => {
        setWebdavSyncStatus(event.stage);
        if (!event.domain) return;
        setWebdavDomainProgress((current) => ({
            ...current,
            [event.domain as AppSyncDomainKey]: {
                stage: event.stage,
                current: event.current,
                total: event.total,
                status: event.status,
            },
        }));
    };

    const syncWebdav = async () => {
        if (!webdavReady) {
            message.error(t("config.webdav.missingUrl"));
            return;
        }
        setSyncingWebdav(true);
        setWebdavDomainProgress(createWebdavDomainProgress());
        setWebdavSyncStatus(t("config.webdav.preparing"));
        try {
            const result = await syncAppDataToWebdav(webdav, updateWebdavProgress);
            updateWebdavConfig("lastSyncedAt", result.syncedAt);
            message.success(t("config.webdav.completed", { projects: result.projects, assets: result.assets, records: result.imageLogs + result.videoLogs, files: result.uploadedFiles, bytes: formatBytes(result.uploadedBytes) }));
        } catch (error) {
            setWebdavSyncStatus(error instanceof Error ? error.message : t("config.webdav.failed"));
            message.error(error instanceof Error ? error.message : t("config.webdav.failed"));
        } finally {
            setSyncingWebdav(false);
        }
    };

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3 dark:border-stone-800">
                <div className="text-xs text-stone-500">{t("config.fileSecurity")}</div>
                <div className="flex gap-2">
                    <Button icon={<Upload className="size-4" />} onClick={() => configInputRef.current?.click()}>
                        {t("config.import")}
                    </Button>
                    <Button icon={<Download className="size-4" />} onClick={exportAppConfig}>
                        {t("config.export")}
                    </Button>
                    <input ref={configInputRef} type="file" accept="application/json,.json" className="hidden" onChange={(event) => event.target.files?.[0] && void loadConfigFile(event.target.files[0])} />
                </div>
            </div>
            <Tabs
                activeKey={activeTab}
                onChange={(key) => setActiveTab(key as ConfigTabKey)}
                items={[
                    {
                        key: "channels",
                        label: t("config.tabs.channels"),
                        children: (
                            <div>
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                    <div className="text-xs text-stone-500">{t("config.channels.description")}</div>
                                    <Button type="primary" icon={<Plus className="size-4" />} onClick={addChannel}>
                                        {t("config.channels.add")}
                                    </Button>
                                </div>
                                <div className="space-y-3">
                                    {config.channels.map((channel, index) => {
                                        const isComfyui = channel.apiFormat === "comfyui";
                                        const t2iItem = getDefaultWorkflow(channel, "t2i");
                                        const i2iItem = getDefaultWorkflow(channel, "i2i");
                                        const textItem = getDefaultWorkflow(channel, "text");
                                        const videoItem = getDefaultWorkflow(channel, "omniVideo");
                                        const frameVideoItem = getDefaultWorkflow(channel, "frameVideo");
                                        const audioItem = getDefaultWorkflow(channel, "audio");

                                        const inpaintItem = getDefaultWorkflow(channel, "inpaint");
                                        const faceRefineItem = getDefaultWorkflow(channel, "faceRefine");
                                        const depthVideoItem = getDefaultWorkflow(channel, "depthVideo");

                                        return (
                                            <div key={channel.id} className="rounded-lg border border-stone-200 p-4 dark:border-stone-800">
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="truncate text-sm font-semibold">{channel.name || t("config.channels.unnamed")}</span>
                                                            {index === 0 && <Tag color="blue">{t("config.channels.defaultTag")}</Tag>}
                                                        </div>
                                                        <div className="mt-1 truncate text-xs text-stone-500">
                                                            {apiFormatLabel(channel.apiFormat)} · {t("config.channels.modelCount", { count: channel.models.length })} · {isComfyui ? (channel.comfyuiProxyUrl || (channel.id === "local" ? "http://127.0.0.1:8188" : t("config.channels.missingUrl"))) : (channel.baseUrl || t("config.channels.missingUrl"))}
                                                        </div>
                                                    </div>
                                                    <div className="flex shrink-0 gap-2">
                                                        {index !== 0 && (
                                                            <Button size="small" onClick={() => setDefaultChannel(channel.id)}>
                                                                {t("config.channels.setDefault")}
                                                            </Button>
                                                        )}
                                                        <Button
                                                            size="small"
                                                            icon={<Pencil className="size-3.5" />}
                                                            onClick={() => {
                                                                setDraftChannel(null);
                                                                setEditingChannelId(channel.id);
                                                            }}
                                                        >
                                                            {t("common.edit")}
                                                        </Button>
                                                        <Button size="small" danger icon={<Trash2 className="size-3.5" />} onClick={() => deleteChannel(channel.id)} />
                                                    </div>
                                                </div>

                                                {isComfyui && (() => {
                                                    const defaultWorkflows = getDefaultComfyuiWorkflows(channel);
                                                    return (
                                                        <div className="mt-3.5 space-y-4 border-t border-stone-100 pt-3 dark:border-stone-800/80">
                                                            {/* 核心生成工作流 */}
                                                            <div className="space-y-2">
                                                                <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                                                                    核心生成工作流（生图 / 生视频 / 文本 / 音频）
                                                                </div>
                                                                <div className="space-y-2">
                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.t2iWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.t2iWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="t2i"
                                                                                channelId={channel.id}
                                                                                workflowId={t2iItem?.id || defaultWorkflows.t2i?.name}
                                                                                value={t2iItem || channel.comfyuiT2iWorkflow || defaultWorkflows.t2i}
                                                                                defaultWorkflow={defaultWorkflows.t2i}
                                                                                isBuiltin={t2iItem ? Boolean(t2iItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.i2iWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.i2iWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="i2i"
                                                                                channelId={channel.id}
                                                                                workflowId={i2iItem?.id || defaultWorkflows.i2i?.name}
                                                                                value={i2iItem || channel.comfyuiI2iWorkflow || defaultWorkflows.i2i}
                                                                                defaultWorkflow={defaultWorkflows.i2i}
                                                                                isBuiltin={i2iItem ? Boolean(i2iItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.textWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.textWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="text"
                                                                                channelId={channel.id}
                                                                                workflowId={textItem?.id || defaultWorkflows.text?.name}
                                                                                value={textItem || channel.comfyuiTextWorkflow || defaultWorkflows.text}
                                                                                defaultWorkflow={defaultWorkflows.text}
                                                                                isBuiltin={textItem ? Boolean(textItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.videoWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.videoWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="omniVideo"
                                                                                channelId={channel.id}
                                                                                workflowId={videoItem?.id || defaultWorkflows.video?.name}
                                                                                value={videoItem || channel.comfyuiVideoWorkflow || defaultWorkflows.video}
                                                                                defaultWorkflow={defaultWorkflows.video}
                                                                                isBuiltin={videoItem ? Boolean(videoItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.frameVideoWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.frameVideoWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="frameVideo"
                                                                                channelId={channel.id}
                                                                                workflowId={frameVideoItem?.id || defaultWorkflows.frameVideo?.name}
                                                                                value={frameVideoItem || channel.comfyuiFrameVideoWorkflow || defaultWorkflows.frameVideo}
                                                                                defaultWorkflow={defaultWorkflows.frameVideo}
                                                                                isBuiltin={frameVideoItem ? Boolean(frameVideoItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.audioWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.audioWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="audio"
                                                                                channelId={channel.id}
                                                                                workflowId={audioItem?.id || defaultWorkflows.audio?.name}
                                                                                value={audioItem || channel.comfyuiAudioWorkflow || defaultWorkflows.audio}
                                                                                defaultWorkflow={defaultWorkflows.audio}
                                                                                isBuiltin={audioItem ? Boolean(audioItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="border-t border-stone-100 pt-2.5 dark:border-stone-800/60" />

                                                            {/* 工具增强工作流 */}
                                                            <div className="space-y-2">
                                                                <div className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                                                                    工具工作流（Tools：局部编辑 / 人脸修复 / 深度视频）
                                                                </div>
                                                                <div className="space-y-2">
                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.inpaintWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.inpaintWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="inpaint"
                                                                                channelId={channel.id}
                                                                                workflowId={inpaintItem?.id || defaultWorkflows.inpaint?.name}
                                                                                value={inpaintItem || channel.comfyuiInpaintWorkflow || defaultWorkflows.inpaint}
                                                                                defaultWorkflow={defaultWorkflows.inpaint}
                                                                                isBuiltin={inpaintItem ? Boolean(inpaintItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.faceRefineWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.faceRefineWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="faceRefine"
                                                                                channelId={channel.id}
                                                                                workflowId={faceRefineItem?.id || defaultWorkflows.faceRefine?.name}
                                                                                value={faceRefineItem || channel.comfyuiFaceRefineWorkflow || defaultWorkflows.faceRefine}
                                                                                defaultWorkflow={defaultWorkflows.faceRefine}
                                                                                isBuiltin={faceRefineItem ? Boolean(faceRefineItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>

                                                                    <div>
                                                                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                                                            <span className="text-xs font-medium text-stone-600 dark:text-stone-400">{t("config.channelEditor.depthVideoWorkflowTitle")}</span>
                                                                            <span className="text-[11px] text-stone-400">{t("config.channelEditor.depthVideoWorkflowDesc")}</span>
                                                                        </div>
                                                                        <div className="rounded-md border border-stone-100 bg-stone-50/50 p-2 dark:border-stone-800 dark:bg-stone-900/30">
                                                                            <ComfyuiWorkflowEditor
                                                                                channel={channel}
                                                                                category="depthVideo"
                                                                                channelId={channel.id}
                                                                                workflowId={depthVideoItem?.id || defaultWorkflows.depthVideo?.name}
                                                                                value={depthVideoItem || channel.comfyuiDepthVideoWorkflow || defaultWorkflows.depthVideo}
                                                                                defaultWorkflow={defaultWorkflows.depthVideo}
                                                                                isBuiltin={depthVideoItem ? Boolean(depthVideoItem.isBuiltin) : undefined}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ),
                    },
                    {
                        key: "toolbar",
                        label: t("config.tabs.toolbar", "工具栏配置"),
                        children: <ConfigToolbar onNavigateToChannels={() => setActiveTab("channels")} />,
                    },
                    {
                        key: "preferences",
                        label: t("config.tabs.preferences"),
                        children: (
                            <Form layout="vertical" requiredMark={false}>
                                <div className="mb-2 text-sm font-semibold">{t("config.preferences.defaultModels")}</div>
                                <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                                    {modelGroups.map((group) => (
                                        <Form.Item key={group.modelKey} label={t(group.labelKey)} className="mb-0">
                                            <ModelPicker config={config} value={config[group.modelKey]} onChange={(model) => updateConfig(group.modelKey, model)} capability={group.capability} fullWidth />
                                        </Form.Item>
                                    ))}
                                </div>
                                <div className="mb-2 text-sm font-semibold">{t("config.preferences.generation")}</div>
                                <div className="grid gap-4 md:grid-cols-4">
                                    <Form.Item label={t("config.preferences.canvasImageCount")} extra={t("config.preferences.canvasImageCountDescription")} className="mb-4">
                                        <Input
                                            type="number"
                                            min={1}
                                            max={15}
                                            value={config.canvasImageCount}
                                            onChange={(event) => updateConfig("canvasImageCount", event.target.value)}
                                            onBlur={(event) => updateConfig("canvasImageCount", normalizeImageCount(event.target.value))}
                                        />
                                    </Form.Item>
                                    <Form.Item label={t("config.preferences.audioVoice")} className="mb-4">
                                        <Select value={config.audioVoice} options={audioVoiceOptions} onChange={(value) => updateConfig("audioVoice", value)} />
                                    </Form.Item>
                                    <Form.Item label={t("config.preferences.audioFormat")} className="mb-4">
                                        <Select value={config.audioFormat} options={audioFormatOptions} onChange={(value) => updateConfig("audioFormat", value)} />
                                    </Form.Item>
                                    <Form.Item label={t("config.preferences.audioSpeed")} className="mb-4">
                                        <Input
                                            type="number"
                                            min={0.25}
                                            max={4}
                                            step={0.05}
                                            value={config.audioSpeed}
                                            onChange={(event) => updateConfig("audioSpeed", event.target.value)}
                                            onBlur={(event) => updateConfig("audioSpeed", normalizeAudioSpeedValue(event.target.value))}
                                        />
                                    </Form.Item>
                                </div>
                                <Form.Item label={t("config.preferences.audioInstructions")} className="mb-4">
                                    <Input.TextArea rows={2} value={config.audioInstructions} placeholder={t("config.preferences.audioInstructionsPlaceholder")} onChange={(event) => updateConfig("audioInstructions", event.target.value)} />
                                </Form.Item>
                                <Form.Item label={t("config.preferences.systemPrompt")} className="mb-0">
                                    <Input.TextArea rows={4} value={config.systemPrompt} placeholder={t("config.preferences.systemPromptPlaceholder")} onChange={(event) => updateConfig("systemPrompt", event.target.value)} />
                                </Form.Item>
                            </Form>
                        ),
                    },
                    {
                        key: "prompt-sources",
                        label: t("config.tabs.promptSources"),
                        children: <ConfigPromptSources />,
                    },
                    {
                        key: "webdav",
                        label: "WebDAV",
                        children: (
                            <Form layout="vertical" requiredMark={false}>
                                <section className="rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                                    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2 text-sm font-semibold">
                                                <Cloud className="size-4" />
                                                {t("config.webdav.title")}
                                            </div>
                                            <div className="mt-1 text-xs text-stone-500">{t("config.webdav.description")}</div>
                                        </div>
                                        <div className="text-xs text-stone-500">{webdav.lastSyncedAt ? t("config.webdav.lastSynced", { time: formatWebdavTime(webdav.lastSyncedAt, locale) }) : t("config.webdav.neverSynced")}</div>
                                    </div>
                                    <div className="grid gap-4 md:grid-cols-2">
                                        <Form.Item label={t("config.webdav.url")} className="mb-4">
                                            <Input value={webdav.url} placeholder="https://nas.example.com/webdav" onChange={(event) => updateWebdavConfig("url", event.target.value)} />
                                        </Form.Item>
                                        <Form.Item label={t("config.webdav.directory")} extra={t("config.webdav.directoryDescription", { manifest: WEBDAV_MANIFEST_FILE_NAME })} className="mb-4">
                                            <Input value={webdav.directory} placeholder="infinite-canvas" onChange={(event) => updateWebdavConfig("directory", event.target.value)} />
                                        </Form.Item>
                                        <Form.Item label={t("config.webdav.username")} className="mb-0">
                                            <Input value={webdav.username} autoComplete="username" onChange={(event) => updateWebdavConfig("username", event.target.value)} />
                                        </Form.Item>
                                        <Form.Item label={t("config.webdav.password")} className="mb-0">
                                            <Input.Password value={webdav.password} autoComplete="current-password" onChange={(event) => updateWebdavConfig("password", event.target.value)} />
                                        </Form.Item>
                                    </div>
                                    <div className="mt-4 flex flex-wrap items-center gap-2">
                                        <Button icon={<Wifi className="size-4" />} disabled={!webdavReady || syncingWebdav} loading={testingWebdav} onClick={() => void testWebdav()}>
                                            {t("config.webdav.test")}
                                        </Button>
                                        <Button type="primary" icon={<RefreshCw className="size-4" />} disabled={!webdavReady || testingWebdav} loading={syncingWebdav} onClick={() => void syncWebdav()}>
                                            {t(syncingWebdav ? "config.webdav.syncing" : "config.webdav.syncNow")}
                                        </Button>
                                        {webdavSyncStatus ? <span className="text-xs text-stone-500">{syncStageLabel(webdavSyncStatus, t)}</span> : null}
                                    </div>
                                    {syncingWebdav || webdavSyncStatus ? <WebdavProgressGrid progress={webdavDomainProgress} t={t} /> : null}
                                </section>
                            </Form>
                        ),
                    },
                    {
                        key: "local-storage",
                        label: t("config.tabs.localStorage"),
                        children: <ConfigLocalStorage active={activeTab === "local-storage"} />,
                    },
                ]}
            />
            {showDoneButton ? (
                <div className="mt-4 flex justify-end">
                    <Button type="primary" onClick={finishConfig}>
                        {t("common.done")}
                    </Button>
                </div>
            ) : null}
            <ChannelEditorDrawer open={Boolean(editingChannel)} channel={editingChannel} onSave={saveChannel} onClose={closeChannelEditor} />
        </>
    );
}

export function AppConfigModal() {
    const { t } = useTranslation();
    const location = useLocation();
    const isConfigOpen = useConfigStore((state) => state.isConfigOpen);
    const configTab = useConfigStore((state) => state.configTab);
    const setConfigDialogOpen = useConfigStore((state) => state.setConfigDialogOpen);
    const lastLocationKeyRef = useRef(location.key);

    useEffect(() => {
        if (lastLocationKeyRef.current !== location.key) {
            lastLocationKeyRef.current = location.key;
            if (isConfigOpen) {
                setConfigDialogOpen(false);
            }
        }
    }, [location.key, isConfigOpen, setConfigDialogOpen]);

    return (
        <Modal
            title={
                <div>
                    <div className="text-lg font-semibold">{t("config.title")}</div>
                    <div className="mt-1 text-xs font-normal text-stone-500">{t("config.modalDescription")}</div>
                </div>
            }
            open={isConfigOpen}
            width={980}
            centered
            onCancel={() => setConfigDialogOpen(false)}
            styles={{ body: { maxHeight: "72vh", overflowY: "auto", paddingRight: 12 } }}
            footer={null}
        >
            <AppConfigPanel showDoneButton initialTab={configTab} />
        </Modal>
    );
}

function withChannels(config: AiConfig, channels: ModelChannel[], changed?: ModelChannel): AiConfig {
    const defaultChannel = channels[0];
    const defaultUrl = (defaultChannel?.comfyuiProxyUrl || defaultChannel?.baseUrl || config.baseUrl || "").trim().replace(/\/+$/, "");
    const defaultToken = (defaultChannel?.comfyuiProxyToken !== undefined ? defaultChannel.comfyuiProxyToken : defaultChannel?.apiKey || config.apiKey || "").trim();
    const next: AiConfig = {
        ...config,
        channels,
        channelId: defaultChannel?.id || config.channelId,
        models: modelOptionsFromChannels(channels),
        baseUrl: defaultUrl,
        apiKey: defaultToken,
        apiFormat: defaultChannel?.apiFormat || config.apiFormat,
    };
    let imageModel = pickDefaultModel(next, "image", config.imageModel);
    // A freshly added/edited ComfyUI channel becomes the default image model when none is set yet.
    if (!config.imageModel && changed?.apiFormat === "comfyui") {
        const preferred = changed.models.find((model) => model.capability === "image");
        if (preferred) imageModel = encodeChannelModel(changed.id, preferred.name);
    }
    return {
        ...next,
        model: imageModel,
        imageModel,
        videoModel: pickDefaultModel(next, "video", config.videoModel),
        textModel: pickDefaultModel(next, "text", config.textModel),
        audioModel: pickDefaultModel(next, "audio", config.audioModel),
    };
}

function pickDefaultModel(config: AiConfig, capability: ModelCapability, current: string) {
    const options = selectableModelsByCapability(config, capability);
    const normalized = normalizeModelOptionValue(current, config.channels);
    return options.includes(normalized) ? normalized : options[0] || "";
}

function normalizeImageCount(value: string) {
    return String(Math.max(1, Math.min(15, Math.floor(Math.abs(Number(value)) || 3))));
}

function apiFormatLabel(_apiFormat: ApiCallFormat) {
    return "ComfyUI";
}

function formatWebdavTime(value: string, locale: AppLocale) {
    return new Date(value).toLocaleString(locale, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function WebdavProgressGrid({ progress, t }: { progress: Record<AppSyncDomainKey, WebdavDomainProgress>; t: TFunction }) {
    return (
        <div className="mt-3 grid gap-2">
            {webdavDomainKeys.map((key) => {
                const item = progress[key];
                const count = item.total ? `${item.current || 0}/${item.total}` : "";
                return (
                    <div key={key} className="rounded-md border border-stone-200 px-3 py-2 dark:border-stone-800">
                        <div className="mb-1 flex min-w-0 items-center justify-between gap-3 text-xs">
                            <span className="shrink-0 font-medium text-stone-700 dark:text-stone-200">{t(`config.webdav.domains.${domainTranslationKey(key)}`)}</span>
                            <span className="min-w-0 truncate text-right text-stone-500">
                                {syncStageLabel(item.stage, t)}
                                {count ? ` · ${count}` : ""}
                            </span>
                        </div>
                        <Progress percent={getWebdavProgressPercent(item)} size="small" status={getWebdavProgressStatus(item)} showInfo={false} />
                    </div>
                );
            })}
        </div>
    );
}

function domainTranslationKey(domain: AppSyncDomainKey) {
    if (domain === "image-workbench") return "imageWorkbench";
    if (domain === "video-workbench") return "videoWorkbench";
    return domain;
}

function syncStageLabel(stage: string, t: TFunction) {
    if (stage === "等待本地数据加载") return t("config.webdav.stages.localWaiting");
    if (stage === "同步完成") return t("config.webdav.stages.syncComplete");
    if (stage === "等待同步") return t("config.webdav.stages.waiting");
    if (stage === "读取远端清单") return t("config.webdav.stages.remoteManifest");
    if (stage === "读取本地数据") return t("config.webdav.stages.localData");
    if (stage === "下载缺失媒体") return t("config.webdav.stages.downloadMedia");
    if (stage === "写入本地合并结果") return t("config.webdav.stages.writeMerge");
    if (stage === "上传新增媒体") return t("config.webdav.stages.uploadMedia");
    if (stage === "媒体已齐全") return t("config.webdav.stages.mediaReady");
    if (stage === "媒体无需上传") return t("config.webdav.stages.mediaSkipped");
    if (stage === "检查缺失媒体") return t("config.webdav.stages.checkMissingMedia");
    if (stage === "下载媒体") return t("config.webdav.stages.downloadMediaFile");
    if (stage === "检查本地媒体") return t("config.webdav.stages.checkLocalMedia");
    if (stage.startsWith("上传媒体 ")) return t("config.webdav.stages.uploadMediaFile", { size: stage.slice(5) });
    if (stage === "完成") return t("config.webdav.stages.complete");
    if (stage.startsWith("上传清单 ")) return t("config.webdav.stages.uploadManifest", { size: stage.slice(5) });
    return stage;
}

function getWebdavProgressPercent(item: WebdavDomainProgress) {
    if (item.status === "success") return 100;
    if (item.total) return Math.min(100, Math.round(((item.current || 0) / item.total) * 100));
    if (item.status === "exception") return 100;
    if (item.stage === "等待同步") return 0;
    if (item.stage === "读取远端清单") return 12;
    if (item.stage === "读取本地数据") return 24;
    if (item.stage === "下载缺失媒体") return 36;
    if (item.stage === "写入本地合并结果") return 58;
    if (item.stage === "上传新增媒体") return 66;
    if (item.stage === "媒体已齐全" || item.stage === "媒体无需上传") return 74;
    if (item.stage.startsWith("上传清单")) return 90;
    return item.status === "active" ? 30 : 0;
}

function getWebdavProgressStatus(item: WebdavDomainProgress): "normal" | "active" | "success" | "exception" {
    if (item.status === "success" || item.status === "exception") return item.status;
    return item.status === "active" ? "active" : "normal";
}

function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
