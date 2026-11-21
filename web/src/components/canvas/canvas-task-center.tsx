import { useState } from "react";
import { Button, Modal, Popover, Progress, Tabs, Tooltip, message } from "antd";
import { useTranslation } from "react-i18next";
import {
    AlertTriangle,
    CheckCircle2,
    Copy,
    FileText,
    Image as ImageIcon,
    ListTodo,
    Loader2,
    Music,
    Navigation,
    RotateCw,
    Trash2,
    Video,
    X,
} from "lucide-react";
import {
    useTaskQueueSummary,
    useTaskQueueList,
    useTaskStore,
    type TaskItemRecord,
} from "@/stores/canvas/use-task-store";
import { taskEngine } from "@/services/api/task/engine";
import { resolveModelChannel, useConfigStore } from "@/stores/use-config-store";
import { useThemeStore } from "@/stores/use-theme-store";
import { canvasThemes } from "@/lib/canvas-theme";

export interface CanvasTaskCenterProps {
    onLocateNode?: (nodeId: string) => void;
    onRetryTask?: (record: TaskItemRecord) => void;
    onCancelTask?: (nodeId: string) => void;
    onCancelAll?: () => void;
}

function getNodeIcon(nodeType?: string) {
    switch (nodeType) {
        case "video":
            return <Video className="size-3.5" />;
        case "audio":
            return <Music className="size-3.5" />;
        case "text":
            return <FileText className="size-3.5" />;
        default:
            return <ImageIcon className="size-3.5" />;
    }
}

export function CanvasTaskCenter({ onLocateNode, onRetryTask, onCancelTask, onCancelAll }: CanvasTaskCenterProps) {
    const { t } = useTranslation();
    const colorTheme = useThemeStore((state) => state.theme);
    const theme = canvasThemes[colorTheme];

    const config = useConfigStore((state) => state.config);
    const effectiveChannel = config.channels?.find((c) => c.id === config.channelId)
        || config.channels?.[0]
        || resolveModelChannel(config, config.model || config.imageModel || "");

    const summary = useTaskQueueSummary();
    const { activeList, completedList } = useTaskQueueList();
    const clearCompletedTasks = useTaskStore((state) => state.clearCompletedTasks);

    const [popoverOpen, setPopoverOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<string>("active");
    const [cancellingAll, setCancellingAll] = useState(false);

    // 全部取消确认
    const handleConfirmCancelAll = () => {
        Modal.confirm({
            title: t("canvas.taskCenter.cancelAll"),
            content: t("canvas.taskCenter.cancelAllConfirm"),
            okText: t("common.confirm", "确定"),
            cancelText: t("common.cancel", "取消"),
            okButtonProps: { danger: true },
            centered: true,
            onOk: async () => {
                setCancellingAll(true);
                try {
                    if (onCancelAll) {
                        onCancelAll();
                    }
                    await taskEngine.cancelAllTasks(effectiveChannel);
                    message.success(t("canvas.taskCenter.cancelAllDone", "已中止所有正在进行的任务"));
                } catch {
                    message.error(t("canvas.taskCenter.cancelFailed", "中止任务失败"));
                } finally {
                    setCancellingAll(false);
                }
            },
        });
    };

    // 单任务取消
    const handleCancelSingle = async (item: TaskItemRecord, event: React.MouseEvent) => {
        event.stopPropagation();
        try {
            if (onCancelTask) {
                onCancelTask(item.nodeId);
            } else {
                await taskEngine.cancelTask(item.taskId, effectiveChannel);
            }
            message.info(t("canvas.taskCenter.taskCancelled"));
        } catch {
            message.error(t("canvas.taskCenter.cancelFailed", "取消任务失败"));
        }
    };

    // 复制错误信息
    const handleCopyError = (errorMsg: string | undefined, event: React.MouseEvent) => {
        event.stopPropagation();
        if (!errorMsg) return;
        navigator.clipboard.writeText(errorMsg).then(() => {
            message.success(t("canvas.taskCenter.errorCopied"));
        });
    };

    // 触发按钮标题与文案：仅当存在真实在途活跃任务时才显示数量徽标，避免终态失败历史误导为进行中任务
    const buttonText = summary.activeCount > 0
        ? summary.pendingCount > 0
            ? t("canvas.taskCenter.buttonWithPending", {
                  running: summary.runningCount,
                  pending: summary.pendingCount,
              })
            : t("canvas.taskCenter.buttonActive", { count: summary.activeCount })
        : t("canvas.taskCenter.buttonText");

    const buttonTooltip = summary.activeCount > 0
        ? t("canvas.taskCenter.buttonTitle")
        : summary.hasError
          ? `${t("canvas.taskCenter.buttonTitle")} (${summary.errorCount} 个失败记录)`
          : t("canvas.taskCenter.buttonTitle");

    const renderTaskCard = (item: TaskItemRecord) => {
        const { snapshot } = item;
        const isRunning = snapshot.phase === "running";
        const isPending = snapshot.phase === "pending";
        const isSuccess = snapshot.phase === "success";
        const isError = snapshot.phase === "error";
        const isCancelled = snapshot.phase === "cancelled";

        const primaryArtifact = snapshot.artifacts?.[0];

        return (
            <div
                key={item.taskId}
                onClick={() => onLocateNode?.(item.nodeId)}
                className="group relative cursor-pointer rounded-xl border p-2.5 transition hover:shadow-md"
                style={{
                    borderColor: isError
                        ? "rgba(239, 68, 68, 0.4)"
                        : isRunning
                          ? "rgba(59, 130, 246, 0.4)"
                          : theme.node.stroke,
                    background: theme.mode === "dark" ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.015)",
                }}
            >
                {/* 顶部标识行 */}
                <div className="flex items-center justify-between gap-1.5 pb-1">
                    <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold" style={{ color: theme.node.text }}>
                        <span className="opacity-75">{getNodeIcon(item.nodeType)}</span>
                        <span className="truncate">{item.nodeTitle || item.nodeId}</span>
                        {item.modelName ? (
                            <span
                                className="max-w-[120px] truncate rounded px-1.5 py-0.5 text-[10px] font-normal"
                                style={{
                                    background: theme.mode === "dark" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
                                    color: theme.node.text,
                                }}
                            >
                                {item.modelName}
                            </span>
                        ) : null}
                    </div>

                    {/* 状态徽标与快捷按钮 */}
                    <div className="flex items-center gap-1">
                        {isPending ? (
                            <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                {t("canvas.taskCenter.taskPending")} #{snapshot.queuePosition || 1}
                            </span>
                        ) : null}

                        {isRunning ? (
                            <span className="flex items-center gap-1 rounded bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                                <Loader2 className="size-2.5 animate-spin" />
                                <span>{snapshot.progressPct || 0}%</span>
                            </span>
                        ) : null}

                        {isSuccess ? (
                            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                {t("canvas.taskCenter.taskSuccess")}
                            </span>
                        ) : null}

                        {isError ? (
                            <span className="rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">
                                {t("canvas.taskCenter.taskFailed")}
                            </span>
                        ) : null}

                        {isCancelled ? (
                            <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                style={{
                                    background: theme.mode === "dark" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
                                    color: theme.node.text,
                                    opacity: 0.7,
                                }}
                            >
                                {t("canvas.taskCenter.taskCancelled")}
                            </span>
                        ) : null}

                        {/* 操作动作 */}
                        <Tooltip title={t("canvas.taskCenter.locateNode")}>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onLocateNode?.(item.nodeId);
                                }}
                                className="grid size-6 place-items-center rounded-md transition hover:bg-black/5 dark:hover:bg-white/10"
                                style={{ color: theme.node.text }}
                            >
                                <Navigation className="size-3 opacity-60 hover:opacity-100" />
                            </button>
                        </Tooltip>

                        {isPending || isRunning ? (
                            <Tooltip title={t("canvas.taskCenter.cancelTask")}>
                                <button
                                    type="button"
                                    onClick={(e) => handleCancelSingle(item, e)}
                                    className="grid size-6 place-items-center rounded-md text-red-500 transition hover:bg-red-500/10"
                                >
                                    <X className="size-3.5" />
                                </button>
                            </Tooltip>
                        ) : null}

                        {isError && onRetryTask ? (
                            <Tooltip title={t("canvas.taskCenter.retryTask")}>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onRetryTask(item);
                                    }}
                                    className="grid size-6 place-items-center rounded-md text-blue-500 transition hover:bg-blue-500/10"
                                >
                                    <RotateCw className="size-3" />
                                </button>
                            </Tooltip>
                        ) : null}
                    </div>
                </div>

                {/* 提示词摘要 */}
                {item.promptDigest ? (
                    <div className="line-clamp-1 py-0.5 text-[11px] opacity-70" style={{ color: theme.node.text }}>
                        {item.promptDigest}
                    </div>
                ) : null}

                {/* 执行中进度条与节点步骤 */}
                {isRunning ? (
                    <div className="pt-1.5">
                        <Progress
                            percent={snapshot.progressPct || 0}
                            size="small"
                            showInfo={false}
                            strokeColor="#3b82f6"
                        />
                        {snapshot.progressNode ? (
                            <div className="flex items-center justify-between pt-0.5 text-[10px] opacity-60" style={{ color: theme.node.text }}>
                                <span>{snapshot.progressNode.classType}</span>
                                <span>
                                    {snapshot.progressNode.step !== undefined && snapshot.progressNode.steps !== undefined
                                        ? `${snapshot.progressNode.step}/${snapshot.progressNode.steps}`
                                        : ""}
                                </span>
                            </div>
                        ) : null}
                    </div>
                ) : null}

                {/* 错误详情展示与复制 */}
                {isError && snapshot.error ? (
                    <div className="mt-1.5 flex items-center justify-between rounded bg-red-500/5 px-2 py-1 text-[11px] text-red-600 dark:text-red-400">
                        <span className="truncate pr-1">{snapshot.error}</span>
                        <Tooltip title={t("canvas.taskCenter.copyError")}>
                            <button
                                type="button"
                                onClick={(e) => handleCopyError(snapshot.error, e)}
                                className="shrink-0 transition hover:opacity-75"
                            >
                                <Copy className="size-3" />
                            </button>
                        </Tooltip>
                    </div>
                ) : null}

                {/* 产物微缩预览 */}
                {isSuccess && primaryArtifact ? (
                    <div className="mt-1.5 flex items-center gap-2">
                        {primaryArtifact.type === "image" && primaryArtifact.url ? (
                            <img
                                src={primaryArtifact.url}
                                alt=""
                                className="size-10 rounded border object-cover"
                                style={{ borderColor: theme.node.stroke }}
                            />
                        ) : primaryArtifact.type === "video" && primaryArtifact.url ? (
                            <video
                                src={primaryArtifact.url}
                                className="size-10 rounded border object-cover"
                                style={{ borderColor: theme.node.stroke }}
                            />
                        ) : primaryArtifact.type === "audio" ? (
                            <div
                                className="flex size-10 items-center justify-center rounded border"
                                style={{ borderColor: theme.node.stroke, color: theme.node.text }}
                            >
                                <Music className="size-5 opacity-70" />
                            </div>
                        ) : primaryArtifact.type === "text" && primaryArtifact.text ? (
                            <div
                                className="line-clamp-2 max-h-10 max-w-[200px] overflow-hidden rounded border px-1.5 py-1 text-[10px] opacity-75"
                                style={{ borderColor: theme.node.stroke, color: theme.node.text }}
                            >
                                {primaryArtifact.text}
                            </div>
                        ) : null}
                        <span className="text-[10px] opacity-50" style={{ color: theme.node.text }}>
                            {t("canvas.taskCenter.taskSuccess")} · 点击卡片聚焦
                        </span>
                    </div>
                ) : null}
            </div>
        );
    };

    const popoverContent = (
        <div className="w-[360px] space-y-2 py-0.5" style={{ color: theme.node.text }}>
            {/* Header 行 */}
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: theme.node.stroke }}>
                <div className="flex items-center gap-2">
                    <ListTodo className="size-4 text-blue-500" />
                    <span className="text-sm font-semibold">{t("canvas.taskCenter.title")}</span>
                    <span className="text-xs opacity-50">
                        ({summary.activeCount} 活跃 / 共 {summary.totalCount})
                    </span>
                </div>

                <div className="flex items-center gap-1">
                    {summary.activeCount > 0 ? (
                        <Button
                            size="small"
                            type="text"
                            danger
                            loading={cancellingAll}
                            onClick={handleConfirmCancelAll}
                            className="!h-6 !px-2 !text-xs font-medium"
                        >
                            {t("canvas.taskCenter.cancelAll")}
                        </Button>
                    ) : null}

                    {completedList.length > 0 ? (
                        <Button
                            size="small"
                            type="text"
                            icon={<Trash2 className="size-3" />}
                            onClick={clearCompletedTasks}
                            className="!h-6 !px-2 !text-xs font-medium opacity-70 hover:opacity-100"
                        >
                            {t("canvas.taskCenter.clearCompleted")}
                        </Button>
                    ) : null}
                </div>
            </div>

            {/* 双 Tabs 分组 */}
            <Tabs
                activeKey={activeTab}
                onChange={setActiveTab}
                size="small"
                className="task-center-tabs"
                items={[
                    {
                        key: "active",
                        label: t("canvas.taskCenter.tabActive", { count: summary.activeCount }),
                        children: (
                            <div className="max-h-[360px] space-y-2 overflow-y-auto pr-0.5">
                                {activeList.length === 0 ? (
                                    <div
                                        className="flex flex-col items-center justify-center py-10 gap-2"
                                        style={{ color: theme.node.text, opacity: 0.5 }}
                                    >
                                        <ListTodo className="size-8 opacity-40" />
                                        <span className="text-xs">{t("canvas.taskCenter.emptyActive")}</span>
                                    </div>
                                ) : (
                                    activeList.map(renderTaskCard)
                                )}
                            </div>
                        ),
                    },
                    {
                        key: "completed",
                        label: t("canvas.taskCenter.tabCompleted", { count: completedList.length }),
                        children: (
                            <div className="max-h-[360px] space-y-2 overflow-y-auto pr-0.5">
                                {completedList.length === 0 ? (
                                    <div
                                        className="flex flex-col items-center justify-center py-10 gap-2"
                                        style={{ color: theme.node.text, opacity: 0.5 }}
                                    >
                                        <CheckCircle2 className="size-8 opacity-40" />
                                        <span className="text-xs">{t("canvas.taskCenter.emptyCompleted")}</span>
                                    </div>
                                ) : (
                                    completedList.map(renderTaskCard)
                                )}
                            </div>
                        ),
                    },
                ]}
            />
        </div>
    );

    const handleOpenChange = (open: boolean) => {
        setPopoverOpen(open);
        if (open) {
            // 如果进行中为空但历史已完成/错误有记录，自动切到已完成 tab 让用户一目了然
            if (summary.activeCount === 0 && completedList.length > 0) {
                setActiveTab("completed");
            } else if (summary.activeCount > 0) {
                setActiveTab("active");
            }
        }
    };

    return (
        <Popover
            content={popoverContent}
            trigger={["click"]}
            open={popoverOpen}
            onOpenChange={handleOpenChange}
            placement="bottomRight"
            arrow={false}
        >
            <button
                type="button"
                className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: theme.node.text }}
                title={buttonTooltip}
            >
                {/* 动态状态指示灯 */}
                <span className="relative flex size-2 shrink-0">
                    {summary.runningCount > 0 ? (
                        <>
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-blue-400 opacity-75" />
                            <span className="relative inline-flex size-2 rounded-full bg-blue-500" />
                        </>
                    ) : summary.pendingCount > 0 ? (
                        <>
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75" />
                            <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
                        </>
                    ) : summary.hasError ? (
                        <span className="relative inline-flex size-2 rounded-full bg-red-500" />
                    ) : (
                        <ListTodo className="size-3.5 opacity-60" />
                    )}
                </span>
                <span className="max-w-[160px] truncate opacity-90">{buttonText}</span>
            </button>
        </Popover>
    );
}
