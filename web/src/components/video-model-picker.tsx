import { Cascader, Tooltip } from "antd";
import { AlertTriangle, Film, HelpCircle, Server, Sparkles } from "lucide-react";
import { useMemo } from "react";

import {
    BUILTIN_VIDEO_WORKFLOW_MODELS,
    evaluateModelAvailability,
    getModelProfile,
    getModelShortName,
    type WorkflowModelProfile,
} from "@/services/api/models";
import { canvasThemes } from "@/lib/canvas-theme";
import { useThemeStore } from "@/stores/use-theme-store";
import { getDefaultWorkflow, useEffectiveConfig } from "@/stores/use-config-store";
import { ModelPickerTooltipContent } from "@/components/model-picker-tooltip";

export type VideoModelPickerProps = {
    channelId?: string;
    modelId?: string;
    onChange: (channelId: string, modelId: string, profile: WorkflowModelProfile) => void;
    className?: string;
    disabled?: boolean;
    connectedImages?: number;
    connectedVideos?: number;
    connectedAudios?: number;
    promptText?: string;
};

export function VideoModelPicker({
    channelId,
    modelId,
    onChange,
    className = "",
    disabled = false,
    connectedImages = 0,
    connectedVideos = 0,
    connectedAudios = 0,
    promptText = "",
}: VideoModelPickerProps) {
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const config = useEffectiveConfig();

    const channels = useMemo(() => {
        return (config.channels && config.channels.length > 0)
            ? config.channels
            : [{ id: "builtin", name: "系统内置 ComfyUI", baseUrl: "http://127.0.0.1:8188", apiKey: "", apiFormat: "comfyui" as const, models: [] }];
    }, [config.channels]);

    const activeChannel = useMemo(() => {
        return (channelId ? channels.find((c) => c.id === channelId) : null) || channels[0];
    }, [channels, channelId]);

    const activeProfile = useMemo(() => {
        if (modelId) {
            const profile = getModelProfile(modelId);
            if (profile) return profile;
        }
        const defaultWf = activeChannel ? getDefaultWorkflow(activeChannel, "omniVideo") : undefined;
        if (defaultWf) {
            const profile = getModelProfile(defaultWf.id);
            if (profile) return profile;
        }
        return BUILTIN_VIDEO_WORKFLOW_MODELS[0];
    }, [modelId, activeChannel]);

    // 级联递进选项：第一级为 API 提供商 (算力主机)，hover 展开第二级为模型
    const options = useMemo(() => {
        return channels.map((channel) => ({
            value: channel.id,
            label: (
                <div className="flex items-center gap-1.5 py-0.5">
                    <Server className="size-3.5 text-blue-500 shrink-0" />
                    <span className="font-medium text-xs truncate max-w-[140px]">{channel.name || "ComfyUI 主机"}</span>
                </div>
            ),
            rawName: channel.name,
            children: BUILTIN_VIDEO_WORKFLOW_MODELS.map((model) => {
                const isFrame = model.category === "frameVideo";
                const availability = evaluateModelAvailability({
                    targetModel: model,
                    connectedImages,
                    connectedVideos,
                    connectedAudios,
                    promptText,
                    activeChannel: channel,
                });

                const isBlocked = !availability.isSelectable;
                const needsInputs = availability.isSelectable && !availability.isAvailable;

                return {
                    value: model.id,
                    disabled: isBlocked,
                    label: (
                        <div className={`flex items-center justify-between gap-2 py-0.5 min-w-[200px] ${isBlocked ? "opacity-60" : ""}`}>
                            <div className="flex items-center gap-1.5 truncate">
                                {isFrame ? (
                                    <Sparkles className="size-3.5 shrink-0 text-purple-500" />
                                ) : (
                                    <Film className="size-3.5 shrink-0 text-emerald-500" />
                                )}
                                <span className="font-medium text-xs truncate">{model.name}</span>
                            </div>
                            {isBlocked ? (
                                <Tooltip
                                    title={
                                        <div className="space-y-1 text-xs">
                                            <div className="font-semibold text-rose-400">无法切换（资源冲突）：</div>
                                            {availability.blockingReasons.map((r, i) => (
                                                <div key={i} className="flex items-start gap-1">
                                                    <span className="text-rose-400">•</span>
                                                    <span>{r}</span>
                                                </div>
                                            ))}
                                        </div>
                                    }
                                >
                                    <span
                                        className="pointer-events-auto flex items-center gap-0.5 text-rose-500 shrink-0 cursor-help p-0.5 hover:text-rose-600"
                                        onClick={(e) => e.stopPropagation()}
                                        onMouseDown={(e) => e.stopPropagation()}
                                    >
                                        <HelpCircle className="size-3.5" />
                                    </span>
                                </Tooltip>
                            ) : needsInputs ? (
                                <Tooltip
                                    title={
                                        <div className="space-y-1 text-xs">
                                            <div className="font-semibold text-amber-300">选定后前置要求：</div>
                                            {availability.warningReasons.map((r, i) => (
                                                <div key={i} className="flex items-start gap-1">
                                                    <span className="text-amber-400">•</span>
                                                    <span>{r}</span>
                                                </div>
                                            ))}
                                        </div>
                                    }
                                >
                                    <span
                                        className="pointer-events-auto flex items-center gap-0.5 text-amber-500 shrink-0 cursor-help p-0.5 hover:text-amber-600"
                                        onClick={(e) => e.stopPropagation()}
                                        onMouseDown={(e) => e.stopPropagation()}
                                    >
                                        <AlertTriangle className="size-3.5" />
                                    </span>
                                </Tooltip>
                            ) : null}
                        </div>
                    ),
                    model,
                    availability,
                };
            }),
        }));
    }, [channels, connectedImages, connectedVideos, connectedAudios, promptText]);

    const cascaderValue = useMemo(() => {
        return [activeChannel.id, activeProfile.id];
    }, [activeChannel.id, activeProfile.id]);

    const handleCascaderChange = (value: (string | number)[]) => {
        if (!value || value.length < 2) return;
        const selectedChannelId = String(value[0]);
        const selectedModelId = String(value[1]);
        const found = getModelProfile(selectedModelId) || activeProfile;
        onChange(selectedChannelId, found.id, found);
    };

    const activeAvailability = useMemo(() => {
        return evaluateModelAvailability({
            targetModel: activeProfile,
            connectedImages,
            connectedVideos,
            connectedAudios,
            promptText,
            activeChannel,
        });
    }, [activeProfile, connectedImages, connectedVideos, connectedAudios, promptText, activeChannel]);

    const channelIndex = useMemo(() => {
        return channels.findIndex((c) => c.id === activeChannel.id);
    }, [channels, activeChannel.id]);

    return (
        <Tooltip
            title={
                <ModelPickerTooltipContent
                    profile={activeProfile}
                    channel={activeChannel}
                    availability={activeAvailability}
                />
            }
            placement="top"
            mouseEnterDelay={0.4}
        >
            <Cascader
                value={cascaderValue}
                options={options}
                onChange={handleCascaderChange}
                expandTrigger="hover"
                allowClear={false}
                disabled={disabled}
                className={`!h-10 min-w-0 !max-w-[280px] ${className}`}
                styles={{
                    root: {
                        background: "transparent",
                        color: theme.node.text,
                        height: "40px",
                    },
                }}
                displayRender={(_labels, selectedOptions) => {
                    const channelOpt = selectedOptions?.[0] as { rawName?: string } | undefined;
                    const modelOpt = selectedOptions?.[1] as { value?: string } | undefined;
                    const profile = getModelProfile(String(modelOpt?.value)) || activeProfile;
                    const isFrame = profile.category === "frameVideo";
                    const channelName = channelOpt?.rawName || activeChannel?.name || "ComfyUI";
                    const badgeLabel = channelIndex >= 0 ? `H${channelIndex + 1}` : "H";

                    return (
                        <div className="flex items-center gap-1.5 truncate text-xs">
                            {channels.length > 1 && (
                                <span
                                    title={`算力主机: ${channelName}`}
                                    className="shrink-0 px-1 py-0.5 rounded text-[10px] leading-none bg-blue-500/15 text-blue-500 font-mono font-medium"
                                >
                                    {badgeLabel}
                                </span>
                            )}
                            {isFrame ? (
                                <Sparkles className="size-3.5 shrink-0 text-purple-500" />
                            ) : (
                                <Film className="size-3.5 shrink-0 text-emerald-500" />
                            )}
                            <span className="truncate font-medium">{getModelShortName(profile)}</span>
                            {!activeAvailability.isAvailable && (
                                <span className="flex items-center gap-0.5 text-[10px] text-amber-500 font-medium shrink-0">
                                    <AlertTriangle className="size-3" />
                                </span>
                            )}
                        </div>
                    );
                }}
            />
        </Tooltip>
    );
}
