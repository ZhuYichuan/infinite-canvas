import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent as ReactChangeEvent, DragEvent as ReactDragEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Group, Video } from "lucide-react";
import { saveAs } from "file-saver";
import { useTranslation } from "react-i18next";

import { requestImageQuestion } from "@/services/api/image";
import { taskEngine } from "@/services/api/task";
import type { TaskArtifact } from "@/services/api/task/types";
import { useTaskStore, type TaskItemRecord } from "@/stores/canvas/use-task-store";
import { generateRandomSeed, validateVideoToolInputs } from "@/services/api/comfyui";
import { requestAudioGeneration, storeGeneratedAudio } from "@/services/api/audio";
import { requestVideoGeneration, storeGeneratedVideo } from "@/services/api/video";
import { getModelProfile } from "@/services/api/models";
import { defaultConfig, findWorkflow, getDefaultComfyWorkflowItems, getDefaultWorkflow, inpaintModelOptions, resolveModelChannel, useConfigStore, useEffectiveConfig, type AiConfig } from "@/stores/use-config-store";
import { resolveImageUrl, uploadImage } from "@/services/image-storage";
import { resolveMediaUrl, uploadMediaFile } from "@/services/file-storage";
import { nanoid } from "nanoid";
import { getDataUrlByteSize, readImageMeta } from "@/lib/image-utils";
import { canvasThemes, type CanvasBackgroundMode } from "@/lib/canvas-theme";
import { useAssetStore } from "@/stores/use-asset-store";
import { useThemeStore } from "@/stores/use-theme-store";
import { cropDataUrl, splitDataUrl, upscaleDataUrl } from "@/lib/canvas/canvas-image-data";
import { CANVAS_NODE_MAX_BOUND, fitNodeSize, isAspectRatioClose, nodeSizeFromRatio, resolveSkeletonDimensions } from "@/lib/canvas/canvas-node-size";
import { captureVideoFrame, type VideoFramePosition } from "@/lib/canvas/canvas-video-frame";
import { extractAudioFromVideo } from "@/lib/canvas/canvas-video-audio";
import { App, Button, Modal } from "antd";
import { NODE_DEFAULT_SIZE, getNodeSpec } from "@/constant/canvas";
import { ActiveConnectionPath, ConnectionPath } from "@/components/canvas/canvas-connections";
import { CanvasConfigComposer } from "@/components/canvas/canvas-config-composer";
import { CanvasConfigNodePanel } from "@/components/canvas/canvas-config-node-panel";
import { CanvasNodeContextMenu } from "@/components/canvas/canvas-context-menu";
import { CanvasNodeCropDialog, type CanvasImageCropRect } from "@/components/canvas/canvas-node-crop-dialog";
import { CanvasNodeMaskEditDialog, type CanvasImageMaskEditPayload } from "@/components/canvas/canvas-node-mask-edit-dialog";
import { CanvasNodeSplitDialog, type CanvasImageSplitParams } from "@/components/canvas/canvas-node-split-dialog";
import { CanvasNodeUpscaleDialog, type CanvasImageUpscaleParams } from "@/components/canvas/canvas-node-upscale-dialog";
import { CanvasFaceRefineModal } from "@/components/canvas/canvas-face-refine-modal";
import { CanvasDepthVideoModal } from "@/components/canvas/canvas-depth-video-modal";
import { buildNodeGenerationContext, buildNodeGenerationInputs, buildNodeResponseMessages, hydrateNodeGenerationContext, type NodeGenerationContext, type NodeGenerationInput } from "@/components/canvas/canvas-node-generation";
import { CanvasNodeHoverToolbar, CanvasNodeInfoModal } from "@/components/canvas/canvas-node-hover-toolbar";
import { CanvasNodeInspectorOverlay } from "@/components/canvas/canvas-node-inspector-overlay";
import { InfiniteCanvas } from "@/components/canvas/infinite-canvas";
import { Minimap } from "@/components/canvas/canvas-mini-map";
import { CanvasNode } from "@/components/canvas/canvas-node";
import { CanvasAlignmentGuides } from "@/components/canvas/canvas-alignment-guides";
import { CanvasMultiSelectionOverlay } from "@/components/canvas/canvas-multi-selection-overlay";
import { calculateAlignmentSnap, type AlignmentGuideLine } from "@/lib/canvas/canvas-alignment-snapping";
import { CanvasNodePromptPanel, type CanvasNodeGenerationMode } from "@/components/canvas/canvas-node-prompt-panel";
import { CanvasToolbar } from "@/components/canvas/canvas-toolbar";
import { AssetPickerModal, type InsertAssetPayload } from "@/components/canvas/asset-picker-modal";
import { resolveAudioMimeType } from "@/lib/audio-generation";
import { CanvasSidePanel } from "@/components/canvas/canvas-side-panel";
import { CanvasZoomControls } from "@/components/canvas/canvas-zoom-controls";
import { useAgentStore } from "@/stores/use-agent-store";
import { useCanvasStore, type CanvasProject } from "@/stores/canvas/use-canvas-store";
import { useCollabStore } from "@/stores/use-collab-store";
import { useCanvasCollab } from "@/pages/canvas/hooks/use-canvas-collab";
import { CanvasCollabCursors, CanvasCollabSelectionOutlines } from "@/components/canvas/canvas-collab-cursors";
import { CanvasCollabModal } from "@/components/canvas/canvas-collab-modal";
import { useAgentBridge } from "@/pages/canvas/hooks/use-agent-bridge";
import { usePluginHost } from "@/pages/canvas/hooks/use-plugin-host";
import { buildNodeMentionReferences, getGroupResourceNodes, isCanvasReferenceNode, type CanvasResourceReference } from "@/lib/canvas/canvas-resource-references";
import { exportCanvasProjects, safeFileName } from "@/lib/canvas/canvas-export";
import { generateDuplicateNodeTitle, generateNextNodeTitle } from "@/lib/canvas/canvas-node-naming";
import { applyNodeConfigPatch, audioMetadata, buildAudioGenerationMetadata, buildImageGenerationMetadata, cloneNodeMetadata, createCanvasNode, createDefaultNodeMetadata, imageMetadata, videoMetadata } from "@/lib/canvas/canvas-node-factory";
import { failCanvasGeneration, settleCanvasGeneration } from "@/lib/canvas/canvas-generation-settlement";
import {
    calculateGroupBoundsForNodes,
    captureEnclosedNodesIntoGroup,
    doesSegmentIntersectBezierCurve,
    findContainingGroupId,
    findGroupDropTarget,
    fitGroupToEnclosedChildren,
    getAllInvalidConnectionIds,
    getConnectionBezierCurve,
    getConnectionRejectionDetail,
    getConnectionTargetAnchor,
    isNodeEnclosedInGroup,
    normalizeConnection,
    snapNodesIntoGroup,
    syncGroupMembershipAfterTransform,
    ungroupCanvasGroup,
    validateInputConnection,
} from "@/lib/canvas/canvas-node-geometry";
import {
    audioExtension,
    buildGeneratedNodeConnections,
    buildGenerationConfig,
    buildPastedNodeConnections,
    calculateBranchNodePosition,
    duplicateIncomingConnections,
    generateNextSeed,
    generationReferenceUrls,
    getGenerationCount,
    getInputSummary,
    hydrateAssistantImages,
    hydrateCanvasImages,
    countInterruptedTasks,
    hasInterruptedGeneration,
    imageExtension,
    isAudioFile,
    isGenerationCanceled,
    isInterruptedGenerationError,
    resetInterruptedGeneration,
    restoreGenerationContext,
    getVideoToolCategory,
    snapshotVideoToolInputs,
    shouldMarkGenerationSourceStatus,
    resolveImageGenerationSize,
    updateNodeGenerationProgress,
    type NodeGenerationProgressDetail,
} from "@/lib/canvas/canvas-generation-helpers";
import { getNodeDefinition, isBuiltinNodeType as isBuiltinType, useNodeRegistryVersion } from "@/lib/canvas/node-registry";
import { registerBuiltinNodes } from "@/components/canvas/nodes/builtin-nodes";
import { CanvasInterruptedBanner } from "@/components/canvas/canvas-interrupted-banner";
import { CanvasPluginManagerModal } from "@/components/canvas/canvas-plugin-manager-modal";
import { CanvasRefreshShell } from "@/components/canvas/canvas-refresh-shell";
import { CanvasTopBar } from "@/components/canvas/canvas-top-bar";
import { ConnectionCreateMenu, NodeCreateMenu, type PendingConnectionCreate } from "@/components/canvas/canvas-create-menus";
import {
    CanvasNodeType,
    type CanvasAssistantImage,
    type CanvasAssistantSession,
    type CanvasConnection,
    type CanvasGenerationIntent,
    type CanvasNodeData,
    type CanvasNodeImage,
    type CanvasNodeText,
    type CanvasNodeMetadata,
    type CanvasNodeTypeId,
    type ConnectionHandle,
    type ContextMenuState,
    type Position,
    type SelectionBox,
    type ViewportTransform,
} from "@/types/canvas";
import type { ReferenceImage } from "@/types/image";
import type { ReferenceAudio } from "@/types/media";

// Register built-in nodes in the shared registry once when the module loads.
registerBuiltinNodes();

type CanvasClipboard = {
    nodes: CanvasNodeData[];
    connections: CanvasConnection[];
};

type ConnectionDropTarget = {
    nodeId: string | null;
    isNearNode: boolean;
    rejectedNodeId?: string | null;
    rejectionReason?: string | null;
};

type CanvasHistoryEntry = Pick<CanvasClipboard, "nodes" | "connections"> & {
    chatSessions: CanvasAssistantSession[];
    activeChatId: string | null;
    backgroundMode: CanvasBackgroundMode;
    showImageInfo: boolean;
};

type CanvasGenerationRequest = {
    targetNodeId: string;
    originNodeId: string;
    runningNodeId: string;
    controller: AbortController;
};

const VIDEO_NODE_MAX_WIDTH = 420;
const VIDEO_NODE_MAX_HEIGHT = 420;
// Stable empty reference array prevents `... || []` from invalidating CanvasNode's React.memo on every render.
const EMPTY_REFERENCES: CanvasResourceReference[] = [];
const CONNECTION_HANDLE_HIT_RADIUS = 40;
const CONNECTION_NODE_HIT_PADDING = 32;
const NODE_STATUS_IDLE = "idle" as const;
const NODE_STATUS_LOADING = "loading" as const;
const NODE_STATUS_SUCCESS = "success" as const;
const NODE_STATUS_ERROR = "error" as const;
export default function CanvasPage() {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) return <CanvasRefreshShell />;

    return <InfiniteCanvasPage />;
}

function CanvasPreviewVideo({ src }: { src: string }) {
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const playPromise = video.play();
        if (playPromise !== undefined) {
            playPromise.catch(() => {
                // Autoplay with sound may be blocked by browser policy until user interacts
            });
        }

        return () => {
            video.pause();
        };
    }, [src]);

    return <video ref={videoRef} src={src} controls autoPlay playsInline loop className="max-h-[80vh] max-w-full rounded-xl bg-black object-contain shadow-2xl" />;
}

function InfiniteCanvasPage() {
    const { message, modal } = App.useApp();
    const { t } = useTranslation();
    // Subscribe to the registry version so plugin registration changes rerender the canvas.
    const nodeRegistryVersion = useNodeRegistryVersion((state) => state.version);
    const params = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const projectId = params.id || "";
    const localAgentConnected = useAgentStore((state) => state.connected);
    const localAgentActivity = useAgentStore((state) => state.activity);
    const localAgentEnabled = useAgentStore((state) => state.enabled);
    const fragmentBootstrap = useAgentStore((state) => state.fragmentBootstrap);
    const agentPanelOpen = useAgentStore((state) => state.panelOpen);
    const toggleAgentPanel = useAgentStore((state) => state.togglePanel);
    const openAgentPanel = useAgentStore((state) => state.openPanel);
    const containerRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const uploadTargetRef = useRef<{ nodeId?: string; position?: Position } | null>(null);
    const clipboardRef = useRef<CanvasClipboard | null>(null);
    const historyRef = useRef<{ past: CanvasHistoryEntry[]; future: CanvasHistoryEntry[] }>({ past: [], future: [] });
    const lastHistoryRef = useRef<CanvasHistoryEntry | null>(null);
    const historyCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const viewportSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const applyingHistoryRef = useRef(false);
    const historyPausedRef = useRef(false);
    const rafRef = useRef<number | null>(null);
    const nodeDraggingRef = useRef(false);
    const dragRef = useRef<{
        isDraggingNode: boolean;
        hasMoved: boolean;
        startX: number;
        startY: number;
        initialSelectedNodes: { id: string; x: number; y: number }[];
        snappedDx?: number;
        snappedDy?: number;
    }>({
        isDraggingNode: false,
        hasMoved: false,
        startX: 0,
        startY: 0,
        initialSelectedNodes: [],
    });
    const pendingDragMoveRef = useRef<{ clientX: number; clientY: number; altKey: boolean } | null>(null);
    const lastInvalidConnectionIdsRef = useRef<Set<string> | null>(null);
    const cachedConfigInputsRef = useRef<Map<string, NodeGenerationInput[]> | null>(null);
    const cachedMentionReferencesRef = useRef<Map<string, ReturnType<typeof buildNodeMentionReferences>> | null>(null);

    const config = useConfigStore((state) => state.config);
    const effectiveConfig = useEffectiveConfig();
    const inpaintOptions = inpaintModelOptions(effectiveConfig);
    const isAiConfigReady = useConfigStore((state) => state.isAiConfigReady);
    const openConfigDialog = useConfigStore((state) => state.openConfigDialog);
    const addAsset = useAssetStore((state) => state.addAsset);
    const cleanupAssetImages = useAssetStore((state) => state.cleanupImages);
    const hydrated = useCanvasStore((state) => state.hydrated);
    const createProject = useCanvasStore((state) => state.createProject);
    const openProject = useCanvasStore((state) => state.openProject);
    const updateProject = useCanvasStore((state) => state.updateProject);
    const renameProject = useCanvasStore((state) => state.renameProject);
    const deleteProjects = useCanvasStore((state) => state.deleteProjects);
    const currentProject = useCanvasStore((state) => state.projects.find((project) => project.id === projectId));
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const [nodes, setNodes] = useState<CanvasNodeData[]>([]);
    const [connections, setConnections] = useState<CanvasConnection[]>([]);
    const [chatSessions, setChatSessions] = useState<CanvasAssistantSession[]>([]);
    const [activeChatId, setActiveChatId] = useState<string | null>(null);
    const [viewport, setViewport] = useState<ViewportTransform>({ x: 0, y: 0, k: 1 });
    const [canvasTool, setCanvasTool] = useState<"select" | "pan">("select");
    const [size, setSize] = useState({ width: 1200, height: 720 });
    const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
    const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [connectingParams, setConnectingParams] = useState<ConnectionHandle | null>(null);
    const [connectionTargetNodeId, setConnectionTargetNodeId] = useState<string | null>(null);
    const [connectionRejectedNodeId, setConnectionRejectedNodeId] = useState<string | null>(null);
    const [pendingConnectionCreate, setPendingConnectionCreate] = useState<PendingConnectionCreate | null>(null);
    const [mouseWorld, setMouseWorld] = useState<Position>({ x: 0, y: 0 });
    const [selectionBox, setSelectionBox] = useState<SelectionBox | null>(null);
    const [laserCutLine, setLaserCutLine] = useState<{ start: Position; end: Position } | null>(null);
    const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuideLine[]>([]);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [nodeCreatePosition, setNodeCreatePosition] = useState<Position | null>(null);
    const [runningNodeIds, setRunningNodeIds] = useState<Set<string>>(() => new Set());
    const [isMiniMapOpen, setIsMiniMapOpen] = useState(false);
    const [backgroundMode, setBackgroundMode] = useState<CanvasBackgroundMode>("lines");
    const [showImageInfo, setShowImageInfo] = useState(false);
    const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
    const [deleteConfirmNodes, setDeleteConfirmNodes] = useState<Set<string> | null>(null);
    const [assetPickerOpen, setAssetPickerOpen] = useState(false);
    const [projectLoaded, setProjectLoaded] = useState(false);
    const [toolbarNodeId, setToolbarNodeId] = useState<string | null>(null);
    const [editingTitleNodeId, setEditingTitleNodeId] = useState<string | null>(null);
    const [nodeImageSettingsOpen, setNodeImageSettingsOpen] = useState(false);
    const [dialogNodeId, setDialogNodeId] = useState<string | null>(null);
    const [infoNodeId, setInfoNodeId] = useState<string | null>(null);
    const [pluginManagerOpen, setPluginManagerOpen] = useState(false);
    const [cropNodeId, setCropNodeId] = useState<string | null>(null);
    const [maskEditNodeId, setMaskEditNodeId] = useState<string | null>(null);
    const [splitNodeId, setSplitNodeId] = useState<string | null>(null);
    const [upscaleNodeId, setUpscaleNodeId] = useState<string | null>(null);
    const [faceRefineNode, setFaceRefineNode] = useState<CanvasNodeData | null>(null);
    const [depthVideoNode, setDepthVideoNode] = useState<CanvasNodeData | null>(null);
    const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);
    const [previewImageId, setPreviewImageId] = useState<string | null>(null);
    const [titleEditing, setTitleEditing] = useState(false);
    const [titleDraft, setTitleDraft] = useState("");
    const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
    const [expandedBatchNodeIds, setExpandedBatchNodeIds] = useState<Set<string>>(new Set());
    const [isNodeDragging, setIsNodeDragging] = useState(false);
    const [isNodeResizing, setIsNodeResizing] = useState(false);
    const [dropTargetGroupId, setDropTargetGroupId] = useState<string | null>(null);
    const [referencePickerNodeId, setReferencePickerNodeId] = useState<string | null>(null);
    const [interruptedBannerDismissed, setInterruptedBannerDismissed] = useState(false);
    const [isResumingInterrupted, setIsResumingInterrupted] = useState(false);
    const [autoResumeTriggered, setAutoResumeTriggered] = useState(false);
    const [autoResumeFailed, setAutoResumeFailed] = useState(false);

    const nodesRef = useRef(nodes);
    const connectionsRef = useRef(connections);
    const selectedNodeIdsRef = useRef(selectedNodeIds);
    const selectedConnectionIdRef = useRef(selectedConnectionId);
    const viewportRef = useRef(viewport);
    const focusAnimRef = useRef<number | null>(null);
    const generateNodeRef = useRef<((nodeId: string, mode: CanvasNodeGenerationMode, prompt: string, intent?: CanvasGenerationIntent) => Promise<void>) | null>(null);
    const connectingParamsRef = useRef(connectingParams);
    const connectionTargetNodeIdRef = useRef(connectionTargetNodeId);
    const connectionRejectedNodeIdRef = useRef(connectionRejectedNodeId);
    const selectionBoxRef = useRef(selectionBox);
    const laserCutLineRef = useRef<{ start: Position; end: Position } | null>(null);
    const pendingConnectionCreateRef = useRef(pendingConnectionCreate);
    const generationRequestsRef = useRef(new Map<string, CanvasGenerationRequest>());

    const activeRoomId = useCollabStore((state) => state.activeRoomId);
    const collabRole = useCollabStore((state) => state.role);
    const startCollaboration = useCollabStore((state) => state.startCollaboration);
    const isViewer = Boolean(activeRoomId && collabRole === "viewer");
    const isViewerRef = useRef(isViewer);
    useEffect(() => {
        isViewerRef.current = isViewer;
    }, [isViewer]);

    const lastCursorBroadcastRef = useRef(0);

    const { broadcastCanvasSync, broadcastNodesPatch, broadcastGenerationStatus, broadcastCursor } = useCanvasCollab({
        onRemoteCanvasUpdate: (remoteNodes, remoteConnections, remoteTitle) => {
            setNodes(remoteNodes);
            setConnections(remoteConnections);
            if (remoteTitle && !titleEditing) setTitleDraft(remoteTitle);
        },
        onRemoteNodesPatch: (remoteNodes, remoteConnections) => {
            setNodes(remoteNodes);
            setConnections(remoteConnections);
        },
        onRemoteGenerationStatus: (nodeId, status, errorDetails, metadata) => {
            setNodes((prev) =>
                prev.map((n) =>
                    n.id === nodeId
                        ? {
                              ...n,
                              metadata: {
                                  ...n.metadata,
                                  ...metadata,
                                  status,
                                  errorDetails,
                              },
                          }
                        : n,
                ),
            );
        },
        getCurrentSnapshot: () => ({
            nodes: nodesRef.current,
            connections: connectionsRef.current,
            title: currentProject?.title || "",
        }),
    });

    const roomParam = searchParams.get("room");
    useEffect(() => {
        if (roomParam && activeRoomId !== roomParam) {
            let savedHostToken: string | null = null;
            try {
                savedHostToken = sessionStorage.getItem(`infinite-canvas:collab_host_${roomParam}`);
            } catch {
                // ignore
            }
            const currentHostToken = useCollabStore.getState().hostToken || savedHostToken;
            startCollaboration(roomParam, currentHostToken ? "host" : "viewer", currentHostToken || undefined);
        }
    }, [roomParam, activeRoomId, startCollaboration]);

    const handleStartCollab = useCallback(
        (roomId: string) => {
            startCollaboration(roomId, "host");
            setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                next.set("room", roomId);
                return next;
            }, { replace: true });
            broadcastCanvasSync(nodesRef.current, connectionsRef.current, currentProject?.title);
        },
        [broadcastCanvasSync, currentProject?.title, setSearchParams, startCollaboration],
    );

    const handleStopCollab = useCallback(() => {
        useCollabStore.getState().disconnect();
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.delete("room");
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    const createHistoryEntry = useCallback(
        (): CanvasHistoryEntry => ({
            nodes: nodesRef.current,
            connections: connectionsRef.current,
            chatSessions,
            activeChatId,
            backgroundMode,
            showImageInfo,
        }),
        [activeChatId, backgroundMode, chatSessions, showImageInfo],
    );

    const cleanupCanvasFiles = useCallback(
        (extra?: unknown) => {
            cleanupAssetImages({ extra, history: historyRef.current, lastHistory: lastHistoryRef.current });
        },
        [cleanupAssetImages],
    );

    const startGenerationRequest = useCallback((targetNodeId: string, originNodeId: string, runningId = originNodeId, controller = new AbortController()) => {
        const previous = generationRequestsRef.current.get(targetNodeId);
        if (previous?.controller !== controller) previous?.controller.abort();
        generationRequestsRef.current.set(targetNodeId, { targetNodeId, originNodeId, runningNodeId: runningId, controller });
        setRunningNodeIds((current) => {
            const next = new Set(current);
            next.add(runningId);
            if (targetNodeId) next.add(targetNodeId);
            if (previous && previous.runningNodeId !== runningId && previous.runningNodeId !== targetNodeId && ![...generationRequestsRef.current.values()].some((request) => request.runningNodeId === previous.runningNodeId || request.targetNodeId === previous.runningNodeId)) {
                next.delete(previous.runningNodeId);
            }
            return next;
        });

        // 统一向任务中心同步任务项记录
        const targetNode = nodesRef.current.find((n) => n.id === targetNodeId) || nodesRef.current.find((n) => n.id === originNodeId);
        useTaskStore.getState().recordTask({
            taskId: targetNodeId,
            nodeId: targetNodeId,
            nodeTitle: targetNode?.title || targetNodeId,
            nodeType: targetNode?.type,
            modelName: targetNode?.metadata?.model,
            promptDigest: targetNode?.metadata?.prompt ? targetNode.metadata.prompt.slice(0, 60) : undefined,
            createdAt: Date.now(),
            snapshot: {
                jobId: targetNodeId,
                phase: "running",
                progressPct: 0,
            },
        });

        return controller;
    }, []);

    const finishGenerationRequest = useCallback((targetNodeId: string, controller: AbortController) => {
        const request = generationRequestsRef.current.get(targetNodeId);
        if (request?.controller !== controller) return;
        generationRequestsRef.current.delete(targetNodeId);
        setRunningNodeIds((current) => {
            const next = new Set(current);
            next.delete(targetNodeId);
            const remaining = [...generationRequestsRef.current.values()];
            if (!remaining.some((item) => item.runningNodeId === request.runningNodeId || item.targetNodeId === request.runningNodeId)) {
                next.delete(request.runningNodeId);
            }
            if (!remaining.some((item) => item.originNodeId === request.originNodeId || item.targetNodeId === request.originNodeId)) {
                next.delete(request.originNodeId);
            }
            return next;
        });

        // 检查终态并同步至任务中心
        const targetNode = nodesRef.current.find((n) => n.id === targetNodeId);
        const hasSuccess = targetNode?.metadata?.status === NODE_STATUS_SUCCESS || Boolean(targetNode?.metadata?.content) || Boolean(targetNode?.metadata?.images?.some((img) => Boolean(img.content)));
        if (hasSuccess) {
            const mappedTaskId = useTaskStore.getState().nodeTaskMap[targetNodeId] || targetNodeId;
            if (useTaskStore.getState().activeTasks[mappedTaskId]) {
                useTaskStore.getState().setTaskSnapshot(mappedTaskId, {
                    jobId: mappedTaskId,
                    phase: "success",
                }, targetNodeId);
            }
        }
    }, []);

    const syncNodeTaskProgress = useCallback((
        targetNodeId: string,
        mode: string,
        nodeTitle: string,
        modelName: string | undefined,
        promptDigest: string | undefined,
        getJobId: () => string,
        setJobId: (id: string) => void,
        status: string,
        detail?: NodeGenerationProgressDetail,
    ) => {
        if (status === "submitted" && detail?.jobId) {
            const nextJobId = detail.jobId;
            setJobId(nextJobId);
            if (targetNodeId !== nextJobId) {
                useTaskStore.getState().removeTask(targetNodeId);
            }
            useTaskStore.getState().recordTask({
                taskId: nextJobId,
                nodeId: targetNodeId,
                nodeTitle,
                nodeType: mode,
                modelName,
                promptDigest,
                createdAt: Date.now(),
                snapshot: {
                    jobId: nextJobId,
                    phase: "pending",
                    queuePosition: detail?.queuePosition || 1,
                },
            });
        } else {
            const jobId = getJobId();
            if (!jobId) return;
            if (status === "pending") {
                useTaskStore.getState().setTaskSnapshot(jobId, {
                    jobId,
                    phase: "pending",
                    queuePosition: detail?.queuePosition,
                }, targetNodeId);
            } else if (status === "running") {
                useTaskStore.getState().setTaskSnapshot(jobId, {
                    jobId,
                    phase: "running",
                    progressPct: detail?.progressPct,
                    progressNode: detail?.progressNodeClassType ? {
                        classType: detail.progressNodeClassType,
                        step: detail.progressNodeStep,
                        steps: detail.progressNodeSteps,
                    } : undefined,
                }, targetNodeId);
            } else if (status === "network_retry") {
                useTaskStore.getState().setTaskSnapshot(jobId, {
                    jobId,
                    phase: "running",
                    networkRetry: {
                        count: 1,
                        maxRetries: 5,
                        baseUrl: "",
                        message: detail?.message,
                    },
                }, targetNodeId);
            }
        }
    }, []);

    const syncNodeTaskSuccess = useCallback((
        targetNodeId: string,
        jobId: string,
        artifact: TaskArtifact,
    ) => {
        const finalJobId = jobId || useTaskStore.getState().nodeTaskMap[targetNodeId];
        if (!finalJobId) return;
        useTaskStore.getState().setTaskSnapshot(finalJobId, {
            jobId: finalJobId,
            phase: "success",
            artifacts: [artifact],
        }, targetNodeId);
    }, []);

    const syncNodeTaskError = useCallback((
        targetNodeId: string,
        jobId: string,
        error: unknown,
    ) => {
        const isCanceled = isGenerationCanceled(error);
        const finalTaskId = jobId || useTaskStore.getState().nodeTaskMap[targetNodeId] || targetNodeId;
        useTaskStore.getState().setTaskSnapshot(finalTaskId, {
            jobId: finalTaskId,
            phase: isCanceled ? "cancelled" : "error",
            error: error instanceof Error ? error.message : String(error),
        }, targetNodeId);
    }, []);

    const stopGenerationByRunningId = useCallback((runningId: string) => {
        const affectedNodeIds = new Set<string>();
        generationRequestsRef.current.forEach((request) => {
            if (request.runningNodeId !== runningId && request.targetNodeId !== runningId && request.originNodeId !== runningId) return;
            request.controller.abort();
            generationRequestsRef.current.delete(request.targetNodeId);
            affectedNodeIds.add(request.targetNodeId);
            affectedNodeIds.add(request.originNodeId);
            affectedNodeIds.add(request.runningNodeId);
        });
        setRunningNodeIds((current) => {
            const next = new Set(current);
            affectedNodeIds.forEach((id) => next.delete(id));
            next.delete(runningId);
            return next;
        });
        const existingTaskId = useTaskStore.getState().nodeTaskMap[runningId] || runningId;
        useTaskStore.getState().setTaskSnapshot(existingTaskId, {
            jobId: existingTaskId,
            phase: "cancelled",
            error: "任务已被中断取消",
        }, runningId);
        void taskEngine.cancelTaskByNodeId(runningId, resolveModelChannel(effectiveConfig));
        if (!affectedNodeIds.size) {
            return;
        }
        setNodes((prev) =>
            prev.map((node) => {
                if (!affectedNodeIds.has(node.id)) return node;
                const completedImages = node.metadata?.images?.filter((img) => Boolean(img.content)) || [];
                const completedTexts = node.metadata?.texts?.filter((txt) => Boolean(txt.content)) || [];
                const hasSuccess = completedImages.length > 0 || completedTexts.length > 0 || Boolean(node.metadata?.content);
                const primaryImage = completedImages.find((img) => img.id === node.metadata?.primaryImageId) || completedImages[0];
                const primaryText = completedTexts.find((txt) => txt.id === node.metadata?.primaryTextId) || completedTexts[0];
                return {
                    ...node,
                    metadata: {
                        ...node.metadata,
                        status: hasSuccess ? NODE_STATUS_SUCCESS : NODE_STATUS_IDLE,
                        errorDetails: undefined,
                        jobId: undefined,
                        isTimeout: undefined,
                        ...(hasSuccess && primaryImage && !node.metadata?.content
                            ? {
                                  content: primaryImage.content,
                                  storageKey: primaryImage.storageKey,
                                  primaryImageId: primaryImage.id,
                                  naturalWidth: primaryImage.naturalWidth,
                                  naturalHeight: primaryImage.naturalHeight,
                                  bytes: primaryImage.bytes,
                                  mimeType: primaryImage.mimeType,
                              }
                            : {}),
                        ...(hasSuccess && primaryText && !node.metadata?.content
                            ? {
                                  content: primaryText.content,
                                  primaryTextId: primaryText.id,
                              }
                            : {}),
                        images: completedImages.length > 0
                            ? node.metadata?.images?.map((image) =>
                                  image.status === NODE_STATUS_LOADING
                                      ? { ...image, status: NODE_STATUS_IDLE, errorDetails: undefined, jobId: undefined, isTimeout: undefined }
                                      : image,
                              )
                            : undefined,
                        texts: completedTexts.length > 0
                            ? node.metadata?.texts?.map((text) =>
                                  text.status === NODE_STATUS_LOADING
                                      ? { ...text, status: NODE_STATUS_IDLE, errorDetails: undefined, jobId: undefined, isTimeout: undefined }
                                      : text,
                              )
                            : undefined,
                    },
                };
            }),
        );
    }, [effectiveConfig]);

    const confirmStopGeneration = useCallback(
        (nodeId: string) => {
            const instance = modal.confirm({
                title: t("canvas.projectPage.stopTitle"),
                content: t("canvas.projectPage.stopDescription"),
                okText: t("canvas.projectPage.stop"),
                cancelText: t("canvas.projectPage.continue"),
                okButtonProps: { danger: true },
                onOk: () => {
                    try {
                        stopGenerationByRunningId(nodeId);
                    } finally {
                        instance.destroy();
                    }
                },
            });
        },
        [modal, stopGenerationByRunningId, t],
    );

    useEffect(() => {
        if (!hydrated) return;
        setProjectLoaded(false);
        let project = openProject(projectId);
        if (!project) {
            if (searchParams.get("room")) {
                const now = new Date().toISOString();
                const placeholder: CanvasProject = {
                    id: projectId,
                    title: t("canvas.projectPage.collabCanvas", "协同画布"),
                    createdAt: now,
                    updatedAt: now,
                    nodes: [],
                    connections: [],
                    chatSessions: [],
                    activeChatId: null,
                    backgroundMode: "lines",
                    showImageInfo: false,
                    viewport: { x: 0, y: 0, k: 1 },
                };
                useCanvasStore.setState((s) => ({
                    projects: [placeholder, ...s.projects],
                }));
                project = placeholder;
            } else {
                navigate("/canvas", { replace: true });
                return;
            }
        }

        const restore = async () => {
            const restoredNodes = await hydrateCanvasImages(resetInterruptedGeneration(project.nodes));
            const restoredSessions = await hydrateAssistantImages(project.chatSessions || []);
            setNodes(restoredNodes);
            setConnections(project.connections);
            setChatSessions(restoredSessions);
            setActiveChatId(project.activeChatId || null);
            setBackgroundMode(project.backgroundMode);
            setShowImageInfo(project.showImageInfo || false);
            setViewport(project.viewport);
            historyRef.current = { past: [], future: [] };
            if (historyCommitTimerRef.current) {
                clearTimeout(historyCommitTimerRef.current);
                historyCommitTimerRef.current = null;
            }
            lastHistoryRef.current = {
                nodes: restoredNodes,
                connections: project.connections,
                chatSessions: restoredSessions,
                activeChatId: project.activeChatId || null,
                backgroundMode: project.backgroundMode,
                showImageInfo: project.showImageInfo || false,
            };
            setHistoryState({ canUndo: false, canRedo: false });
            setInterruptedBannerDismissed(false);
            setAutoResumeTriggered(false);
            setAutoResumeFailed(false);
            setProjectLoaded(true);
        };
        void restore();
    }, [hydrated, navigate, openProject, projectId]);

    useEffect(() => {
        if (!projectLoaded || !["new", "recent", "choose"].includes(searchParams.get("mode") || "")) return;
        if (!searchParams.has("agentUrl") && !localAgentEnabled && !fragmentBootstrap) openAgentPanel();
    }, [fragmentBootstrap, localAgentEnabled, openAgentPanel, projectLoaded, searchParams]);

    useEffect(() => {
        if (!projectLoaded || applyingHistoryRef.current || historyPausedRef.current) return;
        const next = createHistoryEntry();
        const previous = lastHistoryRef.current;
        if (
            previous?.nodes === next.nodes &&
            previous.connections === next.connections &&
            previous.chatSessions === next.chatSessions &&
            previous.activeChatId === next.activeChatId &&
            previous.backgroundMode === next.backgroundMode &&
            previous.showImageInfo === next.showImageInfo
        )
            return;

        if (historyCommitTimerRef.current) clearTimeout(historyCommitTimerRef.current);
        historyCommitTimerRef.current = setTimeout(() => {
            const current = createHistoryEntry();
            const last = lastHistoryRef.current;
            if (!last) return;
            historyRef.current.past = [...historyRef.current.past.slice(-49), last];
            historyRef.current.future = [];
            setHistoryState({ canUndo: true, canRedo: false });
            lastHistoryRef.current = current;
            historyCommitTimerRef.current = null;
        }, 180);

        return () => {
            if (historyCommitTimerRef.current) {
                clearTimeout(historyCommitTimerRef.current);
                historyCommitTimerRef.current = null;
            }
        };
    }, [activeChatId, backgroundMode, chatSessions, connections, createHistoryEntry, nodes, projectLoaded, showImageInfo]);

    useEffect(() => {
        if (!projectLoaded || historyPausedRef.current) return;
        updateProject(projectId, { nodes, connections, chatSessions, activeChatId, backgroundMode, showImageInfo });
        if (activeRoomId && collabRole === "host") {
            broadcastCanvasSync(nodes, connections, currentProject?.title);
        }
    }, [activeChatId, activeRoomId, backgroundMode, broadcastCanvasSync, chatSessions, collabRole, connections, currentProject?.title, nodes, projectId, projectLoaded, showImageInfo, updateProject]);

    useEffect(() => {
        if (!dialogNodeId) setNodeImageSettingsOpen(false);
    }, [dialogNodeId]);

    useEffect(() => {
        if (!projectLoaded) return;
        if (viewportSaveTimerRef.current) clearTimeout(viewportSaveTimerRef.current);
        viewportSaveTimerRef.current = setTimeout(() => {
            updateProject(projectId, { viewport: viewportRef.current });
            viewportSaveTimerRef.current = null;
        }, 500);
        return () => {
            if (viewportSaveTimerRef.current) clearTimeout(viewportSaveTimerRef.current);
        };
    }, [projectId, projectLoaded, updateProject, viewport]);

    useLayoutEffect(() => {
        nodesRef.current = nodes;
        connectionsRef.current = connections;
        selectedNodeIdsRef.current = selectedNodeIds;
        selectedConnectionIdRef.current = selectedConnectionId;
        viewportRef.current = viewport;
        connectingParamsRef.current = connectingParams;
        connectionTargetNodeIdRef.current = connectionTargetNodeId;
        pendingConnectionCreateRef.current = pendingConnectionCreate;
    }, [nodes, connections, selectedNodeIds, selectedConnectionId, viewport, connectingParams, connectionTargetNodeId, pendingConnectionCreate]);

    useLayoutEffect(() => {
        selectionBoxRef.current = selectionBox;
    }, [selectionBox]);

    useEffect(() => {
        if (!projectLoaded) return;
        const el = containerRef.current;
        if (!el) return;

        const updateSize = () => {
            const rect = el.getBoundingClientRect();
            setSize({ width: rect.width, height: rect.height });
        };

        updateSize();
        const resizeObserver = new ResizeObserver(updateSize);
        resizeObserver.observe(el);
        return () => resizeObserver.disconnect();
    }, [projectLoaded]);

    const screenToCanvas = useCallback((clientX: number, clientY: number) => {
        const rect = containerRef.current?.getBoundingClientRect();
        const currentViewport = viewportRef.current;
        const localX = clientX - (rect?.left || 0);
        const localY = clientY - (rect?.top || 0);

        return {
            x: (localX - currentViewport.x) / currentViewport.k,
            y: (localY - currentViewport.y) / currentViewport.k,
        };
    }, []);

    const getCanvasCenter = useCallback(() => {
        const rect = containerRef.current?.getBoundingClientRect();
        return screenToCanvas((rect?.left || 0) + (rect?.width || size.width) / 2, (rect?.top || 0) + (rect?.height || size.height) / 2);
    }, [screenToCanvas, size.height, size.width]);

    const setConnecting = useCallback((next: ConnectionHandle | null) => {
        if (isViewerRef.current && next) return;
        connectingParamsRef.current = next;
        setConnectingParams(next);
        if (!next) {
            connectionTargetNodeIdRef.current = null;
            setConnectionTargetNodeId(null);
            connectionRejectedNodeIdRef.current = null;
            setConnectionRejectedNodeId(null);
        }
    }, []);

    const keepNodeToolbar = useCallback(
        (nodeId: string) => {
            if (nodeDraggingRef.current || nodeImageSettingsOpen || !selectedNodeIdsRef.current.has(nodeId)) return;
            setToolbarNodeId(nodeId);
        },
        [nodeImageSettingsOpen],
    );

    const hideNodeToolbar = useCallback(() => {}, []);

    const connectNodes = useCallback(
        (current: ConnectionHandle, targetNodeId: string) => {
            if (current.nodeId === targetNodeId) return;

            const selected = selectedNodeIdsRef.current;
            const isBatch = selected.has(current.nodeId) && selected.size > 1;
            const sourceIds = isBatch ? Array.from(selected) : [current.nodeId];

            const newConnections: CanvasConnection[] = [];
            let currentConnections = connectionsRef.current;

            for (const sourceId of sourceIds) {
                if (sourceId === targetNodeId) continue;
                const connection = normalizeConnection(sourceId, targetNodeId, nodesRef.current, current.handleType, currentConnections);
                if (connection) {
                    const newConn: CanvasConnection = {
                        id: nanoid(),
                        fromNodeId: connection.fromNodeId,
                        toNodeId: connection.toNodeId,
                        kind: "input",
                    };
                    newConnections.push(newConn);
                    currentConnections = [...currentConnections, newConn];
                }
            }

            if (newConnections.length > 0) {
                setConnections((prev) => [...prev, ...newConnections]);
            } else {
                message.warning(t("canvas.projectPage.configConnection"));
            }
            setContextMenu(null);
        },
        [message, t],
    );

    const createConnectedNode = useCallback(
        (type: CanvasNodeType.Image | CanvasNodeType.Text | CanvasNodeType.Config | CanvasNodeType.Video | CanvasNodeType.Audio, pending: PendingConnectionCreate) => {
            const baseMetadata = createDefaultNodeMetadata(type, effectiveConfig) || {};
            const sourceIds = pending.sourceNodeIds && pending.sourceNodeIds.length > 0 ? pending.sourceNodeIds : [pending.connection.nodeId];
            const primarySource = sourceIds.map((id) => nodesRef.current.find((n) => n.id === id)).find((n): n is CanvasNodeData => Boolean(n));
            const sourceMetadata = primarySource?.metadata;

            const inheritedSize = sourceMetadata?.size;
            const inheritedRefWidth = primarySource?.type === CanvasNodeType.Image ? (sourceMetadata?.naturalWidth || primarySource.width) : undefined;
            const inheritedRefHeight = primarySource?.type === CanvasNodeType.Image ? (sourceMetadata?.naturalHeight || primarySource.height) : undefined;

            const metadata: CanvasNodeMetadata = {
                ...baseMetadata,
                ...(inheritedSize ? { size: inheritedSize } : {}),
                ...(inheritedRefWidth ? { naturalWidth: inheritedRefWidth, naturalHeight: inheritedRefHeight } : {}),
                ...(primarySource?.type === CanvasNodeType.Config ? {
                    ...(sourceMetadata?.channelId ? { channelId: sourceMetadata.channelId } : {}),
                    ...(sourceMetadata?.workflowId ? { workflowId: sourceMetadata.workflowId } : {}),
                    ...(sourceMetadata?.modelId ? { modelId: sourceMetadata.modelId } : {}),
                    ...(sourceMetadata?.model ? { model: sourceMetadata.model } : {}),
                } : {}),
            };

            const title = generateNextNodeTitle(type, nodesRef.current);
            const newNode = createCanvasNode(type, pending.position, metadata, title);
            if (type === CanvasNodeType.Image && !newNode.metadata?.content) {
                delete newNode.metadata?.naturalWidth;
                delete newNode.metadata?.naturalHeight;
            }
            const allNodes = [...nodesRef.current, newNode];

            const newConnections: CanvasConnection[] = [];
            let currentConnections = connectionsRef.current;

            for (const sourceId of sourceIds) {
                const connection = normalizeConnection(sourceId, newNode.id, allNodes, pending.connection.handleType, currentConnections);
                if (connection) {
                    const newConn: CanvasConnection = { id: nanoid(), ...connection, kind: "input" };
                    newConnections.push(newConn);
                    currentConnections = [...currentConnections, newConn];
                }
            }

            if (newConnections.length === 0) {
                message.warning(t("canvas.projectPage.configConnection"));
                return;
            }

            setNodes((prev) => [...prev, newNode]);
            setConnections((prev) => [...prev, ...newConnections]);
            setSelectedNodeIds(new Set([newNode.id]));
            setSelectedConnectionId(null);
            if (type !== CanvasNodeType.Text) setDialogNodeId(newNode.id);
            setPendingConnectionCreate(null);
            setConnecting(null);
        },
        [effectiveConfig, message, setConnecting, t],
    );

    const cancelPendingConnectionCreate = useCallback(() => {
        setPendingConnectionCreate(null);
        setConnecting(null);
    }, [setConnecting]);

    const getConnectionDropTarget = useCallback(
        (clientX: number, clientY: number, current: ConnectionHandle): ConnectionDropTarget => {
            const world = screenToCanvas(clientX, clientY);
            const scale = Math.max(viewportRef.current.k, 0.05);
            const padding = CONNECTION_NODE_HIT_PADDING / scale;
            const handleRadius = CONNECTION_HANDLE_HIT_RADIUS / scale;
            let isNearNode = false;
            let bestNodeId: string | null = null;
            let bestRejectedNodeId: string | null = null;
            let bestRejectionReason: string | null = null;
            let bestPriority = Number.POSITIVE_INFINITY;
            const selected = selectedNodeIdsRef.current;
            const isBatch = selected.has(current.nodeId) && selected.size > 1;
            const candidateSourceIds = isBatch ? Array.from(selected) : [current.nodeId];

            [...nodesRef.current]
                .reverse()
                .forEach((node) => {
                    const anchor = getConnectionTargetAnchor(node, current);
                    const dx = world.x - anchor.x;
                    const dy = world.y - anchor.y;
                    const hitsHandle = dx * dx + dy * dy <= handleRadius * handleRadius;
                    const hitsInside = world.x >= node.position.x && world.x <= node.position.x + node.width && world.y >= node.position.y && world.y <= node.position.y + node.height;
                    const hitsExpanded = world.x >= node.position.x - padding && world.x <= node.position.x + node.width + padding && world.y >= node.position.y - padding && world.y <= node.position.y + node.height + padding;

                    if (!hitsHandle && !hitsInside && !hitsExpanded) return;
                    isNearNode = true;
                    const canConnect = candidateSourceIds.some(
                        (sourceId) => sourceId !== node.id && normalizeConnection(sourceId, node.id, nodesRef.current, current.handleType, connectionsRef.current),
                    );
                    if (!canConnect) {
                        if (candidateSourceIds.some((sourceId) => sourceId !== node.id)) {
                            bestRejectedNodeId = node.id;
                            for (const sourceId of candidateSourceIds) {
                                if (sourceId === node.id) continue;
                                const [fromId, toId] =
                                    nodesRef.current.find((n) => n.id === sourceId)?.type === CanvasNodeType.Config && current.handleType === "target"
                                        ? [node.id, sourceId]
                                        : [sourceId, node.id];
                                const detail = getConnectionRejectionDetail(fromId, toId, nodesRef.current, connectionsRef.current);
                                if (detail) {
                                    bestRejectionReason =
                                        detail.defaultMessage ||
                                        t(`canvas.projectPage.${detail.key}`, {
                                            ...detail.params,
                                            defaultValue: detail.defaultMessage,
                                        });
                                    break;
                                }
                            }
                        }
                        return;
                    }

                    const priority = hitsInside ? 0 : hitsHandle ? 1 : 2;
                    if (priority < bestPriority) {
                        bestNodeId = node.id;
                        bestPriority = priority;
                    }
                });

            return {
                nodeId: bestNodeId,
                isNearNode,
                rejectedNodeId: bestNodeId ? null : bestRejectedNodeId,
                rejectionReason: bestNodeId ? undefined : bestRejectionReason,
            };
        },
        [screenToCanvas, t],
    );

    const visibleNodes = useMemo(() => {
        const padding = 280;
        const width = size.width;
        const height = size.height;
        const viewLeft = -viewport.x / viewport.k - padding;
        const viewTop = -viewport.y / viewport.k - padding;
        const viewRight = viewLeft + width / viewport.k + padding * 2;
        const viewBottom = viewTop + height / viewport.k + padding * 2;

        return nodes.filter((node) => node.position.x + node.width > viewLeft && node.position.x < viewRight && node.position.y + node.height > viewTop && node.position.y < viewBottom);
    }, [nodes, size.height, size.width, viewport.k, viewport.x, viewport.y]);

    const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
    const invalidConnectionIds = useMemo(() => {
        if (isNodeDragging && lastInvalidConnectionIdsRef.current !== null) {
            return lastInvalidConnectionIdsRef.current;
        }
        const result = getAllInvalidConnectionIds(nodes, connections);
        lastInvalidConnectionIdsRef.current = result;
        return result;
    }, [connections, isNodeDragging, nodes]);
    // The toolbar follows a single selected node selected by click, creation, marquee, or keyboard.
    // It stays hidden for multi-selection and while isNodeDragging is true.
    const singleSelectedNodeId = selectedNodeIds.size === 1 ? Array.from(selectedNodeIds)[0] : null;
    const toolbarNode = (toolbarNodeId ? nodeById.get(toolbarNodeId) || null : null) || (singleSelectedNodeId ? nodeById.get(singleSelectedNodeId) || null : null);
    const inspectorNode = dialogNodeId ? nodeById.get(dialogNodeId) || null : null;
    const infoNode = infoNodeId ? nodeById.get(infoNodeId) || null : null;
    const cropNode = cropNodeId ? nodeById.get(cropNodeId) || null : null;
    const maskEditNode = maskEditNodeId ? nodeById.get(maskEditNodeId) || null : null;
    const splitNode = splitNodeId ? nodeById.get(splitNodeId) || null : null;
    const upscaleNode = upscaleNodeId ? nodeById.get(upscaleNodeId) || null : null;
    const contextMenuNode = contextMenu?.type === "node" ? nodeById.get(contextMenu.nodeId) || null : null;
    const previewNode = previewNodeId ? nodeById.get(previewNodeId) || null : null;
    const previewContent = previewImageId ? previewNode?.metadata?.images?.find((image) => image.id === previewImageId)?.content : previewNode?.metadata?.content;
    const hasMultipleSelectedNodes = selectedNodeIds.size > 1;
    const activeNodeId = hasMultipleSelectedNodes ? null : hoveredNodeId || (selectedNodeIds.size === 1 ? Array.from(selectedNodeIds)[0] : null);
    const groupChildCountById = useMemo(() => {
        const map = new Map<string, number>();
        nodes.forEach((node) => {
            const groupId = node.metadata?.groupId;
            if (groupId) map.set(groupId, (map.get(groupId) || 0) + 1);
        });
        return map;
    }, [nodes]);
    const relatedHighlight = useMemo(() => {
        const nodeIds = new Set<string>();
        const connectionIds = new Set<string>();

        if (!activeNodeId) return { nodeIds, connectionIds };

        const addNode = (nodeId: string) => {
            nodeIds.add(nodeId);
            if (nodeById.get(nodeId)?.type === CanvasNodeType.Group) nodes.forEach((node) => node.metadata?.groupId === nodeId && nodeIds.add(node.id));
        };
        addNode(activeNodeId);
        connections.forEach((connection) => {
            if (connection.fromNodeId !== activeNodeId && connection.toNodeId !== activeNodeId) return;
            connectionIds.add(connection.id);
            addNode(connection.fromNodeId);
            addNode(connection.toNodeId);
        });

        return { nodeIds, connectionIds };
    }, [activeNodeId, connections, nodeById, nodes]);

    const configInputsById = useMemo(() => {
        if (isNodeDragging && cachedConfigInputsRef.current !== null) {
            return cachedConfigInputsRef.current;
        }
        const map = new Map<string, NodeGenerationInput[]>();
        nodes.forEach((node) => {
            if (node.type !== CanvasNodeType.Config) return;
            map.set(node.id, buildNodeGenerationInputs(node.id, nodes, connections));
        });
        cachedConfigInputsRef.current = map;
        return map;
    }, [connections, isNodeDragging, nodes]);
    const mentionReferencesByNodeId = useMemo(() => {
        if (isNodeDragging && cachedMentionReferencesRef.current !== null) {
            return cachedMentionReferencesRef.current;
        }
        const map = new Map<string, ReturnType<typeof buildNodeMentionReferences>>();
        nodes.forEach((node) => map.set(node.id, buildNodeMentionReferences(node, nodes, connections)));
        cachedMentionReferencesRef.current = map;
        return map;
    }, [connections, isNodeDragging, nodes]);
    const connectedNodesByNodeId = useMemo(() => {
        const map = new Map<string, CanvasNodeData[]>();
        connections.filter((connection) => connection.kind === "input").forEach((connection) => {
            const source = nodeById.get(connection.fromNodeId);
            if (!source) return;
            const connected = map.get(connection.toNodeId);
            if (connected) connected.push(source);
            else map.set(connection.toNodeId, [source]);
        });
        return map;
    }, [connections, nodeById]);
    const referenceConnectedNodeIds = useMemo(() => new Set([referencePickerNodeId, ...(referencePickerNodeId ? connectedNodesByNodeId.get(referencePickerNodeId)?.flatMap((node) => node.type === CanvasNodeType.Group ? [node.id, ...getGroupResourceNodes(node.id, nodes).map((child) => child.id)] : [node.id]) || [] : [])].filter((id): id is string => Boolean(id))), [connectedNodesByNodeId, nodes, referencePickerNodeId]);
    const { applyAgentOps } = useAgentBridge({
        projectId,
        title: currentProject?.title,
        nodes,
        connections,
        selectedNodeIds,
        viewport,
        nodesRef,
        connectionsRef,
        selectedNodeIdsRef,
        viewportRef,
        generateNodeRef,
        setNodes,
        setConnections,
        setSelectedNodeIds,
        setSelectedConnectionId,
        setViewport,
        setContextMenu,
    });

    const { pluginHost, renderPluginPanel, buildNodeToolbarItems } = usePluginHost({
        effectiveConfig,
        isAiConfigReady,
        openConfigDialog,
        theme,
        nodesRef,
        connectionsRef,
        viewportRef,
        setNodes,
        setDialogNodeId,
        applyAgentOps,
    });
    const createNode = useCallback(
        (type: CanvasNodeTypeId, position?: Position) => {
            const targetPosition = position || getCanvasCenter();
            const configMetadata = createDefaultNodeMetadata(type, effectiveConfig);
            const title = generateNextNodeTitle(type, nodesRef.current);
            const newNode = createCanvasNode(type, targetPosition, configMetadata, title);

            setNodes((prev) => {
                if (type === CanvasNodeType.Group) {
                    return prev.map((node) => {
                        if (node.type === CanvasNodeType.Group) return node;
                        if (isNodeEnclosedInGroup(node, newNode)) {
                            return { ...node, metadata: { ...node.metadata, groupId: newNode.id } };
                        }
                        return node;
                    }).concat(newNode);
                }
                return [...prev, newNode];
            });
            setSelectedNodeIds(new Set([newNode.id]));
            setSelectedConnectionId(null);
            const definition = getNodeDefinition(type);
            // Display-only plugin nodes with hidePanel do not open a panel; custom Panels require autoOpenPanel on creation.
            // Plugin nodes declaring useBuiltinPanel open the built-in generation panel on creation, like image nodes.
            // Built-in image, video, and config nodes retain their existing open-on-create behavior.
            const wantsPanel = definition?.hidePanel
                ? false
                : definition?.Panel
                  ? Boolean(definition.autoOpenPanel)
                  : definition?.useBuiltinPanel
                    ? true
                    : isBuiltinType(type) && type !== CanvasNodeType.Text && type !== CanvasNodeType.Group;
            if (wantsPanel) setDialogNodeId(newNode.id);
        },
        [effectiveConfig, getCanvasCenter],
    );

    const groupSelectedNodes = useCallback(() => {
        const currentNodes = nodesRef.current;
        const selectedIds = selectedNodeIdsRef.current;
        const selected = currentNodes.filter((n) => selectedIds.has(n.id));

        if (selected.length > 0) {
            const selectedNonGroup = selected.filter((n) => n.type !== CanvasNodeType.Group);
            const targetNodes = selectedNonGroup.length > 0 ? selectedNonGroup : selected;
            const targetIds = new Set(targetNodes.map((n) => n.id));

            const bounds = calculateGroupBoundsForNodes(targetNodes);
            const groupTitle = generateNextNodeTitle(CanvasNodeType.Group, nodesRef.current);
            const newGroup = createCanvasNode(CanvasNodeType.Group, { x: 0, y: 0 }, undefined, groupTitle);
            newGroup.position = { x: bounds.x, y: bounds.y };
            newGroup.width = bounds.width;
            newGroup.height = bounds.height;

            setNodes((prev) => {
                const nextNodes = prev.map((node) => {
                    if (targetIds.has(node.id)) {
                        return { ...node, metadata: { ...node.metadata, groupId: newGroup.id } };
                    }
                    return node;
                });
                return [...nextNodes, newGroup];
            });
            setSelectedNodeIds(new Set([newGroup.id]));
            setSelectedConnectionId(null);
            message.success(t("canvas.node.groupedSuccess", { count: targetNodes.length }));
            return newGroup.id;
        }

        const center = getCanvasCenter();
        const groupTitle = generateNextNodeTitle(CanvasNodeType.Group, nodesRef.current);
        const newGroup = createCanvasNode(CanvasNodeType.Group, center, undefined, groupTitle);

        setNodes((prev) => {
            let captured = 0;
            const nextNodes = prev.map((node) => {
                if (node.type === CanvasNodeType.Group) return node;
                if (isNodeEnclosedInGroup(node, newGroup)) {
                    captured++;
                    return { ...node, metadata: { ...node.metadata, groupId: newGroup.id } };
                }
                return node;
            });
            if (captured > 0) {
                message.success(t("canvas.node.capturedNodesSuccess", { count: captured }));
            }
            return [...nextNodes, newGroup];
        });
        setSelectedNodeIds(new Set([newGroup.id]));
        setSelectedConnectionId(null);
        return newGroup.id;
    }, [getCanvasCenter, message, t]);

    const ungroupSelected = useCallback(
        (targetGroupId?: string) => {
            const currentNodes = nodesRef.current;
            const selectedIds = selectedNodeIdsRef.current;
            const targetIds = targetGroupId
                ? [targetGroupId]
                : currentNodes.filter((n) => selectedIds.has(n.id) && n.type === CanvasNodeType.Group).map((n) => n.id);

            if (!targetIds.length) return;

            setNodes((prev) => {
                let next = prev;
                for (const gid of targetIds) {
                    next = ungroupCanvasGroup(gid, next);
                }
                return next;
            });
            setSelectedNodeIds(new Set());
            message.success(t("canvas.node.ungroupedSuccess"));
        },
        [message, t],
    );

    const handleCaptureGroupNodes = useCallback(
        (groupId: string) => {
            setNodes((prev) => {
                const { nextNodes, capturedCount } = captureEnclosedNodesIntoGroup(groupId, prev);
                if (capturedCount > 0) {
                    message.success(t("canvas.node.capturedNodesSuccess", { count: capturedCount }));
                } else {
                    message.info(t("canvas.node.noNewNodesCaptured"));
                }
                return nextNodes;
            });
        },
        [message, t],
    );

    const handleFitGroup = useCallback(
        (groupId: string) => {
            setNodes((prev) => fitGroupToEnclosedChildren(groupId, prev));
            message.success(t("canvas.node.fitGroupSuccess"));
        },
        [message, t],
    );

    const handleSelectGroupChildren = useCallback(
        (groupId: string) => {
            const childIds = nodesRef.current.filter((n) => n.metadata?.groupId === groupId).map((n) => n.id);
            if (childIds.length) {
                setSelectedNodeIds(new Set(childIds));
                setSelectedConnectionId(null);
            } else {
                message.info(t("canvas.node.noGroupChildren"));
            }
        },
        [message, t],
    );

    const deleteNodes = useCallback(
        (ids: Set<string>) => {
            if (isViewerRef.current) return;
            if (!ids.size) return;
            const allIds = new Set(ids);
            allIds.forEach((id) => {
                const isRunning = runningNodeIds.has(id);
                const hasRequest = Array.from(generationRequestsRef.current.values()).some(
                    (req) => req.runningNodeId === id || req.targetNodeId === id || req.originNodeId === id,
                );
                const activeTaskId = useTaskStore.getState().nodeTaskMap[id];
                const taskRecord = activeTaskId ? useTaskStore.getState().taskRecords[activeTaskId] : undefined;
                const phase = taskRecord?.snapshot?.phase;
                const isTaskActive = phase === "pending" || phase === "running";

                if (isRunning || hasRequest || isTaskActive) {
                    stopGenerationByRunningId(id);
                }
                if (activeTaskId && isTaskActive) {
                    useTaskStore.getState().setTaskSnapshot(activeTaskId, {
                        ...(taskRecord?.snapshot || { jobId: activeTaskId }),
                        phase: "cancelled",
                        error: "节点已被删除，任务中断",
                    }, id);
                }
                useTaskStore.getState().clearNodeTask(id);
            });
            setNodes((prev) => {
                const next = prev.filter((node) => !allIds.has(node.id));
                return next.map((node) => {
                    const groupId = node.metadata?.groupId;
                    if (groupId && allIds.has(groupId)) return { ...node, metadata: { ...node.metadata, groupId: undefined } };
                    return node;
                });
            });
            setConnections((prev) => prev.filter((conn) => !allIds.has(conn.fromNodeId) && !allIds.has(conn.toNodeId)));
            setSelectedNodeIds(new Set());
            setSelectedConnectionId(null);
            setHoveredNodeId((current) => (current && allIds.has(current) ? null : current));
            setToolbarNodeId((current) => (current && allIds.has(current) ? null : current));
            setDialogNodeId((current) => (current && allIds.has(current) ? null : current));
            setInfoNodeId((current) => (current && allIds.has(current) ? null : current));
            setCropNodeId((current) => (current && allIds.has(current) ? null : current));
            setMaskEditNodeId((current) => (current && allIds.has(current) ? null : current));
            setAngleNodeId((current) => (current && allIds.has(current) ? null : current));
            setPreviewNodeId((current) => (current && allIds.has(current) ? null : current));
            setRunningNodeIds((current) => {
                const next = new Set(current);
                let changed = false;
                allIds.forEach((id) => {
                    if (next.delete(id)) changed = true;
                });
                return changed ? next : current;
            });
            setReferencePickerNodeId((current) => (current && allIds.has(current) ? null : current));
            setExpandedBatchNodeIds((current) => new Set([...current].filter((nodeId) => !allIds.has(nodeId))));
            setContextMenu((current) => (current?.type === "node" && allIds.has(current.nodeId) ? null : current));
            cleanupCanvasFiles({ projectId, nodes: nodesRef.current.filter((node) => !allIds.has(node.id)), chatSessions });
        },
        [chatSessions, cleanupCanvasFiles, projectId, runningNodeIds, stopGenerationByRunningId],
    );

    const confirmDeleteNodes = useCallback((ids: Set<string>) => {
        if (isViewerRef.current || !ids.size) return;
        setDeleteConfirmNodes(new Set(ids));
    }, []);

    const handleConfirmDeleteNodes = useCallback(() => {
        const ids = deleteConfirmNodes;
        setDeleteConfirmNodes(null);
        if (ids && ids.size) {
            deleteNodes(ids);
        }
    }, [deleteConfirmNodes, deleteNodes]);

    const deleteConnections = useCallback((connectionIds: string[] | Set<string>) => {
        const idSet = connectionIds instanceof Set ? connectionIds : new Set(connectionIds);
        if (idSet.size === 0 || isViewerRef.current) return;
        connectionsRef.current = connectionsRef.current.filter((conn) => !idSet.has(conn.id));
        setConnections((prev) => prev.filter((conn) => !idSet.has(conn.id)));
        setSelectedConnectionId((current) => (current && idSet.has(current) ? null : current));
        setContextMenu((current) => (current?.type === "connection" && idSet.has(current.connectionId) ? null : current));
    }, []);

    const deleteConnection = useCallback((connectionId: string) => {
        deleteConnections([connectionId]);
    }, [deleteConnections]);

    const disconnectNodeReference = useCallback((fromNodeId: string, toNodeId: string) => {
        if (isViewerRef.current) return;
        setConnections((prev) => prev.filter((connection) => connection.fromNodeId !== fromNodeId || connection.toNodeId !== toNodeId));
    }, []);

    const connectNodeReference = useCallback(
        (fromNodeId: string, toNodeId: string): boolean => {
            if (isViewerRef.current) return false;
            if (fromNodeId === toNodeId) return false;
            if (connectionsRef.current.some((c) => c.fromNodeId === fromNodeId && c.toNodeId === toNodeId)) {
                return true;
            }
            const rejection = getConnectionRejectionDetail(fromNodeId, toNodeId, nodesRef.current, connectionsRef.current);
            if (rejection) {
                message.warning(rejection.defaultMessage);
                return false;
            }
            const validated = validateInputConnection(fromNodeId, toNodeId, nodesRef.current, connectionsRef.current);
            if (!validated) {
                message.warning(t("canvas.projectPage.configConnection", { defaultValue: "连接不兼容或无法连接" }));
                return false;
            }
            const newConn: CanvasConnection = {
                id: nanoid(),
                fromNodeId: validated.fromNodeId,
                toNodeId: validated.toNodeId,
                kind: "input",
            };
            connectionsRef.current = [...connectionsRef.current, newConn];
            setConnections((prev) => [...prev, newConn]);
            return true;
        },
        [message, t],
    );

    const reorderNodeReferences = useCallback((toNodeId: string, orderedSourceNodeIds: string[]) => {
        if (isViewerRef.current) return;
        setConnections((prev) => {
            const isTargetInput = (c: CanvasConnection) => c.toNodeId === toNodeId && (c.kind === "input" || !c.kind);
            const targetConns = prev.filter(isTargetInput);
            if (targetConns.length <= 1) return prev;

            const connByFromId = new Map(targetConns.map((c) => [c.fromNodeId, c]));
            const reordered: CanvasConnection[] = [];
            for (const fromId of orderedSourceNodeIds) {
                const conn = connByFromId.get(fromId);
                if (conn) {
                    reordered.push(conn);
                    connByFromId.delete(fromId);
                }
            }
            for (const conn of connByFromId.values()) {
                reordered.push(conn);
            }

            const hasChanged = targetConns.some((c, i) => c.id !== reordered[i]?.id);
            if (!hasChanged) return prev;

            let reorderIndex = 0;
            return prev.map((conn) => {
                if (isTargetInput(conn)) {
                    const nextConn = reordered[reorderIndex++];
                    return nextConn ?? conn;
                }
                return conn;
            });
        });
    }, []);

    const startNodeReferenceSelection = useCallback((nodeId: string) => {
        setReferencePickerNodeId(nodeId);
        setSelectedNodeIds(new Set([nodeId]));
        setSelectedConnectionId(null);
        setDialogNodeId(null);
    }, []);

    const exitNodeReferenceSelection = useCallback(() => {
        if (!referencePickerNodeId) return;
        setSelectedNodeIds(new Set([referencePickerNodeId]));
        setDialogNodeId(referencePickerNodeId);
        setReferencePickerNodeId(null);
    }, [referencePickerNodeId]);

    const selectNodeReference = useCallback((fromNodeId: string) => {
        if (!referencePickerNodeId || referenceConnectedNodeIds.has(fromNodeId)) return;
        const source = nodesRef.current.find((node) => node.id === fromNodeId);
        if (!source || !isCanvasReferenceNode(source, nodesRef.current)) return;
        setConnections((prev) => [...prev, { id: nanoid(), fromNodeId, toNodeId: referencePickerNodeId, kind: "input" }]);
    }, [referenceConnectedNodeIds, referencePickerNodeId]);

    useEffect(() => {
        if (!referencePickerNodeId) return;
        const exit = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopImmediatePropagation();
            exitNodeReferenceSelection();
        };
        window.addEventListener("keydown", exit, true);
        return () => window.removeEventListener("keydown", exit, true);
    }, [exitNodeReferenceSelection, referencePickerNodeId]);

    const deselectCanvas = useCallback(() => {
        cancelPendingConnectionCreate();
        setSelectedNodeIds(new Set());
        setSelectedConnectionId(null);
        setContextMenu(null);
        setSelectionBox(null);
        setHoveredNodeId(null);
        setToolbarNodeId(null);
        setDialogNodeId(null);
    }, [cancelPendingConnectionCreate]);

    const clearCanvas = useCallback(() => {
        setNodes([]);
        setConnections([]);
        setInfoNodeId(null);
        setCropNodeId(null);
        setMaskEditNodeId(null);
        setAngleNodeId(null);
        setPreviewNodeId(null);
        setRunningNodeIds(new Set());
        deselectCanvas();
        setClearConfirmOpen(false);
        cleanupCanvasFiles({ projectId, nodes: [], chatSessions: [] });
    }, [cleanupCanvasFiles, deselectCanvas, projectId]);

    const duplicateNode = useCallback((nodeId: string) => {
        const source = nodesRef.current.find((node) => node.id === nodeId);
        if (!source) return;

        const id = `${source.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const clonedMetadata = cloneNodeMetadata(source.metadata, source.type);

        // 如果是 Group 组节点，级联复制组及其包含的所有子节点与内部连线
        if (source.type === CanvasNodeType.Group) {
            const childNodes = nodesRef.current.filter((node) => node.metadata?.groupId === source.id);
            const idMap = new Map<string, string>();
            idMap.set(source.id, id);

            const groupNext: CanvasNodeData = {
                ...source,
                id,
                title: generateDuplicateNodeTitle(source, nodesRef.current),
                position: { x: source.position.x + 36, y: source.position.y + 36 },
                metadata: clonedMetadata,
            };

            const accumulated = [...nodesRef.current, groupNext];
            const childNextNodes: CanvasNodeData[] = childNodes.map((child, index) => {
                const childId = `${child.type}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
                idMap.set(child.id, childId);
                const childMetadata = cloneNodeMetadata(child.metadata, child.type);
                if (childMetadata) childMetadata.groupId = id;
                const childNext: CanvasNodeData = {
                    ...child,
                    id: childId,
                    title: generateDuplicateNodeTitle(child, accumulated),
                    position: { x: child.position.x + 36, y: child.position.y + 36 },
                    metadata: childMetadata,
                };
                accumulated.push(childNext);
                return childNext;
            });

            const allGroupNodeIds = new Set([source.id, ...childNodes.map((c) => c.id)]);
            const groupConnections = connectionsRef.current.filter((c) => allGroupNodeIds.has(c.toNodeId));
            const nextConnections = buildPastedNodeConnections(groupConnections, idMap, nodesRef.current);

            setNodes((prev) => [...prev, groupNext, ...childNextNodes]);
            if (nextConnections.length) {
                connectionsRef.current = [...connectionsRef.current, ...nextConnections];
                setConnections((prev) => [...prev, ...nextConnections]);
            }
            setSelectedNodeIds(new Set([id, ...childNextNodes.map((c) => c.id)]));
            setSelectedConnectionId(null);
            return;
        }

        const next: CanvasNodeData = {
            ...source,
            id,
            title: generateDuplicateNodeTitle(source, nodesRef.current),
            position: { x: source.position.x + 36, y: source.position.y + 36 },
            metadata: clonedMetadata,
        };

        // 如果原节点属于某个组，检查新位置是否仍落在组内；若偏移后脱离了组范围，则清除 groupId
        if (next.metadata?.groupId) {
            const containingGroupId = findContainingGroupId(next, nodesRef.current);
            next.metadata.groupId = containingGroupId;
        }

        const parentConnections = duplicateIncomingConnections(source.id, id, connectionsRef.current, nodesRef.current);

        setNodes((prev) => [...prev, next]);
        if (parentConnections.length) {
            connectionsRef.current = [...connectionsRef.current, ...parentConnections];
            setConnections((prev) => [...prev, ...parentConnections]);
        }
        setSelectedNodeIds(new Set([id]));
        setSelectedConnectionId(null);
        if (next.type !== CanvasNodeType.Group) setDialogNodeId(id);
    }, []);

    const copySelectedNodes = useCallback(() => {
        const selectedIds = new Set(selectedNodeIdsRef.current);
        if (!selectedIds.size) return;

        // 选中组节点时，自动连带包含其组内所有子节点
        nodesRef.current.forEach((node) => {
            if (node.type === CanvasNodeType.Group && selectedIds.has(node.id)) {
                nodesRef.current.forEach((child) => {
                    if (child.metadata?.groupId === node.id) selectedIds.add(child.id);
                });
            }
        });

        const copiedNodes = nodesRef.current
            .filter((node) => selectedIds.has(node.id))
            .map((node) => ({
                ...node,
                position: { ...node.position },
                metadata: node.metadata ? structuredClone(node.metadata) : undefined,
            }));

        if (!copiedNodes.length) return;

        clipboardRef.current = {
            nodes: copiedNodes,
            connections: connectionsRef.current
                .filter((connection) => selectedIds.has(connection.toNodeId))
                .map((connection) => ({ ...connection })),
        };
    }, []);

    const pasteCopiedNodes = useCallback(() => {
        const clipboard = clipboardRef.current;
        if (!clipboard?.nodes.length) return false;

        const center = getCanvasCenter();
        const bounds = clipboard.nodes.reduce(
            (acc, node) => ({
                left: Math.min(acc.left, node.position.x),
                top: Math.min(acc.top, node.position.y),
                right: Math.max(acc.right, node.position.x + node.width),
                bottom: Math.max(acc.bottom, node.position.y + node.height),
            }),
            { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
        );
        const dx = center.x - (bounds.left + bounds.right) / 2;
        const dy = center.y - (bounds.top + bounds.bottom) / 2;
        const idMap = new Map<string, string>();
        const accumulated = [...nodesRef.current];
        const nextNodes = clipboard.nodes.map((node, index) => {
            const id = `${node.type}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
            idMap.set(node.id, id);
            const newNode: CanvasNodeData = {
                ...node,
                id,
                title: generateDuplicateNodeTitle(node, accumulated),
                position: {
                    x: node.position.x + dx,
                    y: node.position.y + dy,
                },
                metadata: cloneNodeMetadata(node.metadata, node.type),
            };
            accumulated.push(newNode);
            return newNode;
        });

        const pastedNodes = nextNodes.map((node) => {
            const oldGroupId = node.metadata?.groupId;
            if (!oldGroupId) return node;
            const mappedGroupId = idMap.get(oldGroupId);
            if (mappedGroupId) {
                return { ...node, metadata: { ...node.metadata, groupId: mappedGroupId } };
            }
            // 若原分组未连带复制，检查新位置是否落在画布上某个既有组内
            const containingGroupId = findContainingGroupId(node, nodesRef.current);
            return { ...node, metadata: { ...node.metadata, groupId: containingGroupId } };
        });

        const nextConnections = buildPastedNodeConnections(clipboard.connections, idMap, nodesRef.current);

        setNodes((prev) => [...prev, ...pastedNodes]);
        if (nextConnections.length) {
            connectionsRef.current = [...connectionsRef.current, ...nextConnections];
            setConnections((prev) => [...prev, ...nextConnections]);
        }
        setSelectedNodeIds(new Set(pastedNodes.map((node) => node.id)));
        setSelectedConnectionId(null);
        setContextMenu(null);
        setDialogNodeId(pastedNodes[0]?.type === CanvasNodeType.Group ? null : pastedNodes[0]?.id || null);
        return true;
    }, [getCanvasCenter]);

    const resetViewport = useCallback(() => {
        setViewport({ x: size.width / 2, y: size.height / 2, k: 1 });
        setContextMenu(null);
    }, [size.height, size.width]);

    const focusNode = useCallback(
        (nodeId: string) => {
            const node = nodesRef.current.find((item) => item.id === nodeId);
            if (!node) return;
            const worldX = node.position.x + node.width / 2;
            const worldY = node.position.y + node.height / 2;
            const k = Math.min(Math.max(Math.min((size.width * 0.6) / node.width, (size.height * 0.6) / node.height), 0.05), 1);
            const target = { x: size.width / 2 - worldX * k, y: size.height / 2 - worldY * k, k };
            setSelectedNodeIds(new Set([nodeId]));
            setSelectedConnectionId(null);
            setContextMenu(null);

            if (focusAnimRef.current) cancelAnimationFrame(focusAnimRef.current);
            const start = { ...viewportRef.current };
            const duration = 450;
            const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
            let startTime: number | null = null;
            const step = (now: number) => {
                if (startTime === null) startTime = now;
                const progress = Math.min((now - startTime) / duration, 1);
                const t = easeOutCubic(progress);
                setViewport({ x: start.x + (target.x - start.x) * t, y: start.y + (target.y - start.y) * t, k: start.k + (target.k - start.k) * t });
                focusAnimRef.current = progress < 1 ? requestAnimationFrame(step) : null;
            };
            focusAnimRef.current = requestAnimationFrame(step);
        },
        [size.height, size.width],
    );

    useEffect(() => () => void (focusAnimRef.current && cancelAnimationFrame(focusAnimRef.current)), []);

    const setZoomScale = useCallback(
        (scale: number) => {
            const nextScale = Math.min(Math.max(scale, 0.05), 5);
            setViewport((prev) => ({
                x: size.width / 2 - ((size.width / 2 - prev.x) / prev.k) * nextScale,
                y: size.height / 2 - ((size.height / 2 - prev.y) / prev.k) * nextScale,
                k: nextScale,
            }));
            setContextMenu(null);
        },
        [size.height, size.width],
    );

    const applyHistory = useCallback((entry: CanvasHistoryEntry) => {
        if (historyCommitTimerRef.current) {
            clearTimeout(historyCommitTimerRef.current);
            historyCommitTimerRef.current = null;
        }
        applyingHistoryRef.current = true;
        setNodes(entry.nodes);
        setConnections(entry.connections);
        setChatSessions(entry.chatSessions);
        setActiveChatId(entry.activeChatId);
        setBackgroundMode(entry.backgroundMode);
        setShowImageInfo(entry.showImageInfo);
        setSelectedNodeIds(new Set());
        setSelectedConnectionId(null);
        setContextMenu(null);
        setTimeout(() => {
            lastHistoryRef.current = entry;
            applyingHistoryRef.current = false;
            setHistoryState({ canUndo: historyRef.current.past.length > 0, canRedo: historyRef.current.future.length > 0 });
        });
    }, []);

    const undoCanvas = useCallback(() => {
        const previous = historyRef.current.past.pop();
        const current = lastHistoryRef.current;
        if (!previous || !current) return;
        historyRef.current.future.push(current);
        applyHistory(previous);
    }, [applyHistory]);

    const redoCanvas = useCallback(() => {
        const next = historyRef.current.future.pop();
        const current = lastHistoryRef.current;
        if (!next || !current) return;
        historyRef.current.past.push(current);
        applyHistory(next);
    }, [applyHistory]);

    const createAndOpenProject = useCallback(() => {
        const id = createProject(t("canvas.defaultTitle", { count: useCanvasStore.getState().projects.length + 1 }));
        navigate(`/canvas/${id}`);
    }, [createProject, navigate, t]);

    const deleteCurrentProject = useCallback(() => {
        deleteProjects([projectId]);
        cleanupAssetImages();
        navigate("/canvas");
    }, [cleanupAssetImages, deleteProjects, navigate, projectId]);

    const exportCurrentProject = useCallback(async () => {
        const project = useCanvasStore.getState().projects.find((item) => item.id === projectId);
        if (!project) return message.error(t("canvas.projectPage.notFound"));
        const hide = message.loading(t("canvas.projectPage.exporting"), 0);
        try {
            await exportCanvasProjects([project], project.title || t("canvas.title"));
            message.success(t("canvas.projectPage.exported"));
        } catch (error) {
            console.error(error);
            message.error(t("canvas.sidePanel.exportFailed"));
        } finally {
            hide();
        }
    }, [message, projectId, t]);

    const handleCanvasMouseDown = useCallback(
        (event: ReactPointerEvent<HTMLDivElement>) => {
            setContextMenu(null);
            setNodeCreatePosition(null);
            setHoveredNodeId(null);
            setToolbarNodeId(null);
            setDialogNodeId(null);
            if (pendingConnectionCreateRef.current) cancelPendingConnectionCreate();
            if (event.button !== 0) return;

            const world = screenToCanvas(event.clientX, event.clientY);

            if (event.altKey) {
                const cut = { start: world, end: world };
                laserCutLineRef.current = cut;
                setLaserCutLine(cut);
                setSelectedConnectionId(null);
                return;
            }

            const nextSelectionBox = {
                startWorldX: world.x,
                startWorldY: world.y,
                currentWorldX: world.x,
                currentWorldY: world.y,
                additive: event.shiftKey,
                initialSelectedNodeIds: event.shiftKey ? Array.from(selectedNodeIdsRef.current) : [],
            };
            selectionBoxRef.current = nextSelectionBox;
            setSelectionBox(nextSelectionBox);
            if (!event.shiftKey) {
                setSelectedNodeIds(new Set());
            }

            setSelectedConnectionId(null);
        },
        [cancelPendingConnectionCreate, screenToCanvas],
    );

    // Selection-only logic shared by the bubbling drag entry point and outer capture handler.
    // Returns the single target ID after the click, or null for multi-selection or deselection, to sync the toolbar.
    const selectNodeByEvent = useCallback((event: Pick<ReactMouseEvent, "shiftKey" | "metaKey" | "ctrlKey">, nodeId: string) => {
        const nextSelected = new Set(selectedNodeIdsRef.current);
        if (event.shiftKey || event.metaKey || event.ctrlKey) {
            if (nextSelected.has(nodeId)) nextSelected.delete(nodeId);
            else nextSelected.add(nodeId);
        } else if (!nextSelected.has(nodeId)) {
            nextSelected.clear();
            nextSelected.add(nodeId);
        }
        setSelectedNodeIds(nextSelected);
        const soloId = nextSelected.size === 1 && nextSelected.has(nodeId) ? nodeId : null;
        setToolbarNodeId(soloId);
        return { nextSelected, soloId };
    }, []);

    // Capture-phase selection lets any inner element, including textarea or iframe, select the node and show its toolbar.
    // It only selects; body onMouseDown still starts dragging, so text selection inside editors does not drag the node.
    // Cache the capture result for the following bubbling drag handler to avoid applying shift-selection twice.
    const pendingSelectionRef = useRef<Set<string> | null>(null);
    const handleNodeSelectCapture = useCallback(
        (event: ReactMouseEvent, nodeId: string) => {
            if (event.button !== 0) return;
            setContextMenu(null);
            setHoveredNodeId(null);
            setSelectedConnectionId(null);
            const { nextSelected } = selectNodeByEvent(event, nodeId);
            pendingSelectionRef.current = nextSelected;
        },
        [selectNodeByEvent],
    );

    const handleNodeMouseDown = useCallback((event: ReactMouseEvent, nodeId: string) => {
        event.stopPropagation();
        if (isViewerRef.current) return;
        // Capture already selected the node; this only starts dragging, with a fallback selection if capture did not run.
        const currentNodes = nodesRef.current;
        const nextSelected = pendingSelectionRef.current ?? selectNodeByEvent(event, nodeId).nextSelected;
        pendingSelectionRef.current = null;
        const dragIds = new Set(nextSelected);
        currentNodes.forEach((node) => {
            if (!nextSelected.has(node.id)) return;
            if (node.type === CanvasNodeType.Group) {
                currentNodes.forEach((child) => {
                    if (child.metadata?.groupId === node.id) dragIds.add(child.id);
                });
            }
        });
        dragRef.current = {
            isDraggingNode: true,
            hasMoved: false,
            startX: event.clientX,
            startY: event.clientY,
            initialSelectedNodes: currentNodes.filter((node) => dragIds.has(node.id)).map((node) => ({ id: node.id, x: node.position.x, y: node.position.y })),
            snappedDx: undefined,
            snappedDy: undefined,
        };
        historyPausedRef.current = true;
        nodeDraggingRef.current = true;
        setIsNodeDragging(true);
    }, []);

    const finishNodeDrag = useCallback((clientX?: number, clientY?: number) => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (!dragRef.current.isDraggingNode) return;

        const wasClick = !dragRef.current.hasMoved && dragRef.current.initialSelectedNodes.length === 1;
        const clickedNodeId = dragRef.current.initialSelectedNodes[0]?.id;
        const currentViewport = viewportRef.current;
        const dx = clientX == null ? 0 : (dragRef.current.snappedDx ?? (clientX - dragRef.current.startX) / currentViewport.k);
        const dy = clientY == null ? 0 : (dragRef.current.snappedDy ?? (clientY - dragRef.current.startY) / currentViewport.k);
        const initialPositions = dragRef.current.initialSelectedNodes;

        setAlignmentGuides([]);
        historyPausedRef.current = false;
        nodeDraggingRef.current = false;
        setIsNodeDragging(false);
        setDropTargetGroupId(null);
        if (dragRef.current.hasMoved && clientX != null && clientY != null) {
            const movedIds = new Set(initialPositions.map((item) => item.id));
            setNodes((prev) => {
                let moved = prev.map((node) => {
                    const initial = initialPositions.find((item) => item.id === node.id);
                    return initial ? { ...node, position: { x: initial.x + dx, y: initial.y + dy } } : node;
                });
                const targetGroup = findGroupDropTarget(movedIds, moved);
                if (targetGroup) return snapNodesIntoGroup(movedIds, moved, targetGroup);

                // 若移动的节点中包含组节点，自动同步该组对画布上其他节点的包含关系
                const movedGroupIds = moved.filter((n) => movedIds.has(n.id) && n.type === CanvasNodeType.Group).map((n) => n.id);
                if (movedGroupIds.length > 0) {
                    for (const gid of movedGroupIds) {
                        moved = syncGroupMembershipAfterTransform(gid, moved);
                    }
                    return moved;
                }

                return moved.map((node) => {
                    if (!movedIds.has(node.id) || node.type === CanvasNodeType.Group) return node;
                    const groupId = findContainingGroupId(node, moved);
                    if (node.metadata?.groupId === groupId) return node;
                    return { ...node, metadata: { ...node.metadata, groupId } };
                });
            });
        }

        dragRef.current.isDraggingNode = false;
        dragRef.current.hasMoved = false;
        dragRef.current.initialSelectedNodes = [];
        dragRef.current.snappedDx = undefined;
        dragRef.current.snappedDy = undefined;
        pendingDragMoveRef.current = null;
        lastInvalidConnectionIdsRef.current = null;
        cachedConfigInputsRef.current = null;
        cachedMentionReferencesRef.current = null;
        if (wasClick && clickedNodeId) {
            const clickedNode = nodesRef.current.find((node) => node.id === clickedNodeId);
            const clickedDefinition = clickedNode ? getNodeDefinition(clickedNode.type) : undefined;
            if (clickedDefinition?.hidePanel) {
                // Clicking a display-only plugin node selects it without opening a lower panel.
                setDialogNodeId((current) => (current === clickedNodeId ? current : null));
            } else if (clickedNode?.type !== CanvasNodeType.Group) {
                setDialogNodeId(clickedNodeId);
            }
        }
    }, []);

    const handleGlobalMouseMove = useCallback(
        (event: MouseEvent) => {
            if (activeRoomId) {
                const now = performance.now();
                if (now - lastCursorBroadcastRef.current > 40) {
                    lastCursorBroadcastRef.current = now;
                    broadcastCursor(screenToCanvas(event.clientX, event.clientY), Array.from(selectedNodeIdsRef.current));
                }
            }
            const currentViewport = viewportRef.current;

            if (dragRef.current.isDraggingNode) {
                pendingDragMoveRef.current = { clientX: event.clientX, clientY: event.clientY, altKey: event.altKey };
                if (rafRef.current) return;
                rafRef.current = requestAnimationFrame(() => {
                    rafRef.current = null;
                    const pending = pendingDragMoveRef.current;
                    if (!pending || !dragRef.current.isDraggingNode) return;

                    const rawDx = (pending.clientX - dragRef.current.startX) / currentViewport.k;
                    const rawDy = (pending.clientY - dragRef.current.startY) / currentViewport.k;
                    const initialPositions = dragRef.current.initialSelectedNodes;
                    if (Math.abs(pending.clientX - dragRef.current.startX) > 3 || Math.abs(pending.clientY - dragRef.current.startY) > 3) {
                        dragRef.current.hasMoved = true;
                    }

                    const snapResult = calculateAlignmentSnap({
                        initialNodes: initialPositions,
                        rawDx,
                        rawDy,
                        allNodes: nodesRef.current,
                        viewportScale: currentViewport.k,
                        disabled: pending.altKey,
                    });

                    const dx = snapResult.snappedDx;
                    const dy = snapResult.snappedDy;
                    dragRef.current.snappedDx = dx;
                    dragRef.current.snappedDy = dy;
                    setAlignmentGuides(snapResult.guides);

                    const movedIds = new Set(initialPositions.map((item) => item.id));
                    const previewNodes = nodesRef.current.map((node) => {
                        const initial = initialPositions.find((item) => item.id === node.id);
                        return initial ? { ...node, position: { x: initial.x + dx, y: initial.y + dy } } : node;
                    });
                    setDropTargetGroupId(findGroupDropTarget(movedIds, previewNodes)?.id || null);

                    setNodes((prev) =>
                        prev.map((node) => {
                            const initial = initialPositions.find((item) => item.id === node.id);
                            return initial ? { ...node, position: { x: initial.x + dx, y: initial.y + dy } } : node;
                        }),
                    );
                });
                return;
            }

            if (selectedNodeIdsRef.current.size > 1 && !dragRef.current.isDraggingNode && !connectingParamsRef.current) {
                setMouseWorld(screenToCanvas(event.clientX, event.clientY));
            }

            if (connectingParamsRef.current && !pendingConnectionCreateRef.current) {
                const dropTarget = getConnectionDropTarget(event.clientX, event.clientY, connectingParamsRef.current);
                connectionTargetNodeIdRef.current = dropTarget.nodeId;
                setConnectionTargetNodeId(dropTarget.nodeId);
                connectionRejectedNodeIdRef.current = dropTarget.rejectedNodeId || null;
                setConnectionRejectedNodeId(dropTarget.rejectedNodeId || null);
                setMouseWorld(screenToCanvas(event.clientX, event.clientY));
            }
        },
        [activeRoomId, broadcastCursor, finishNodeDrag, getConnectionDropTarget, screenToCanvas],
    );

    const finishLaserCut = useCallback(
        (clientX?: number, clientY?: number) => {
            if (!laserCutLineRef.current) return;
            const cut = laserCutLineRef.current;
            laserCutLineRef.current = null;
            setLaserCutLine(null);

            let endPt = cut.end;
            if (typeof clientX === "number" && typeof clientY === "number") {
                endPt = screenToCanvas(clientX, clientY);
            }
            const dist = Math.hypot(endPt.x - cut.start.x, endPt.y - cut.start.y);
            if (dist >= 8) {
                const nodeMap = new Map(nodesRef.current.map((node) => [node.id, node]));
                const toDeleteIds: string[] = [];
                connectionsRef.current.forEach((conn) => {
                    const fromNode = nodeMap.get(conn.fromNodeId);
                    const toNode = nodeMap.get(conn.toNodeId);
                    if (!fromNode || !toNode) return;
                    const curve = getConnectionBezierCurve(fromNode, toNode);
                    if (doesSegmentIntersectBezierCurve(cut.start, endPt, curve)) {
                        toDeleteIds.push(conn.id);
                    }
                });
                if (toDeleteIds.length > 0) {
                    deleteConnections(toDeleteIds);
                }
            }
        },
        [deleteConnections, screenToCanvas],
    );

    const handleGlobalPointerMove = useCallback(
        (event: PointerEvent) => {
            if (laserCutLineRef.current) {
                if (event.buttons === 0) {
                    finishLaserCut(event.clientX, event.clientY);
                    return;
                }
                const world = screenToCanvas(event.clientX, event.clientY);
                const updated = { start: laserCutLineRef.current.start, end: world };
                laserCutLineRef.current = updated;
                setLaserCutLine(updated);
                return;
            }

            const currentSelection = selectionBoxRef.current;
            if (!currentSelection) return;

            if (event.buttons === 0) {
                selectionBoxRef.current = null;
                setSelectionBox(null);
                return;
            }

            const world = screenToCanvas(event.clientX, event.clientY);
            const rectX = Math.min(currentSelection.startWorldX, world.x);
            const rectY = Math.min(currentSelection.startWorldY, world.y);
            const rectW = Math.abs(world.x - currentSelection.startWorldX);
            const rectH = Math.abs(world.y - currentSelection.startWorldY);
            const nextSelected = new Set<string>(currentSelection.additive ? currentSelection.initialSelectedNodeIds : []);

            nodesRef.current
                .forEach((node) => {
                    const intersects = rectX < node.position.x + node.width && rectX + rectW > node.position.x && rectY < node.position.y + node.height && rectY + rectH > node.position.y;

                    if (intersects) nextSelected.add(node.id);
                });

            const nextSelectionBox = { ...currentSelection, currentWorldX: world.x, currentWorldY: world.y };
            selectionBoxRef.current = nextSelectionBox;
            setSelectionBox(nextSelectionBox);
            setSelectedNodeIds(nextSelected);
        },
        [finishLaserCut, screenToCanvas],
    );

    const handleGlobalMouseUp = useCallback(
        (event: MouseEvent) => {
            finishNodeDrag(event.clientX, event.clientY);
            finishLaserCut(event.clientX, event.clientY);

            selectionBoxRef.current = null;
            setSelectionBox(null);

            if (pendingConnectionCreateRef.current) return;

            const currentConnection = connectingParamsRef.current;
            if (currentConnection) {
                const dropTarget = getConnectionDropTarget(event.clientX, event.clientY, currentConnection);
                if (dropTarget.nodeId) {
                    connectNodes(currentConnection, dropTarget.nodeId);
                    setConnecting(null);
                    setConnectionRejectedNodeId(null);
                } else if (dropTarget.rejectedNodeId) {
                    const warningMsg =
                        dropTarget.rejectionReason ||
                        t("canvas.projectPage.connectionQuotaExceeded", {
                            defaultValue: "连接被拒绝：超出模型允许的输入配额或媒体类型不兼容",
                        });
                    message.warning(warningMsg);
                    setConnecting(null);
                    setConnectionRejectedNodeId(null);
                } else if (dropTarget.isNearNode) {
                    setConnecting(null);
                    setConnectionRejectedNodeId(null);
                } else {
                    const selected = selectedNodeIdsRef.current;
                    const isBatch = selected.has(currentConnection.nodeId) && selected.size > 1;
                    const sourceNodeIds = isBatch ? Array.from(selected) : [currentConnection.nodeId];
                    setMouseWorld(screenToCanvas(event.clientX, event.clientY));
                    setPendingConnectionCreate({
                        connection: currentConnection,
                        position: screenToCanvas(event.clientX, event.clientY),
                        sourceNodeIds,
                    });
                }
            }
        },
        [connectNodes, finishNodeDrag, getConnectionDropTarget, message, screenToCanvas, setConnecting, t],
    );

    useEffect(() => {
        const handlePointerUp = (event: PointerEvent) => {
            finishNodeDrag(event.clientX, event.clientY);
            finishLaserCut(event.clientX, event.clientY);
        };
        const cancelNodeDrag = () => {
            finishNodeDrag();
            if (laserCutLineRef.current) {
                laserCutLineRef.current = null;
                setLaserCutLine(null);
            }
        };
        window.addEventListener("mousemove", handleGlobalMouseMove);
        window.addEventListener("mouseup", handleGlobalMouseUp);
        window.addEventListener("pointerup", handlePointerUp);
        window.addEventListener("pointercancel", cancelNodeDrag);
        window.addEventListener("blur", cancelNodeDrag);
        window.addEventListener("pointermove", handleGlobalPointerMove);
        return () => {
            window.removeEventListener("mousemove", handleGlobalMouseMove);
            window.removeEventListener("mouseup", handleGlobalMouseUp);
            window.removeEventListener("pointerup", handlePointerUp);
            window.removeEventListener("pointercancel", cancelNodeDrag);
            window.removeEventListener("blur", cancelNodeDrag);
            window.removeEventListener("pointermove", handleGlobalPointerMove);
        };
    }, [finishLaserCut, finishNodeDrag, handleGlobalMouseMove, handleGlobalMouseUp, handleGlobalPointerMove]);

    const createImageFileNode = useCallback(async (file: File, position: Position) => {
        const image = await uploadImage(file);
        const size = fitNodeSize(image.width, image.height);
        const id = `image-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const newNode: CanvasNodeData = {
            id,
            type: CanvasNodeType.Image,
            title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
            position: { x: position.x - size.width / 2, y: position.y - size.height / 2 },
            width: size.width,
            height: size.height,
            metadata: imageMetadata(image),
        };

        nodesRef.current = [...nodesRef.current, newNode];
        setNodes((prev) => [...prev, newNode]);
        setSelectedNodeIds(new Set([id]));
        setSelectedConnectionId(null);
        setDialogNodeId(id);
    }, []);

    const createVideoFileNode = useCallback(async (file: File, position: Position) => {
        const video = await uploadMediaFile(file, "video");
        const size = fitNodeSize(video.width || 1280, video.height || 720, VIDEO_NODE_MAX_WIDTH, VIDEO_NODE_MAX_HEIGHT);
        const id = `video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const newNode: CanvasNodeData = {
            id,
            type: CanvasNodeType.Video,
            title: generateNextNodeTitle(CanvasNodeType.Video, nodesRef.current),
            position: { x: position.x - size.width / 2, y: position.y - size.height / 2 },
            width: size.width,
            height: size.height,
            metadata: videoMetadata(video),
        };
        nodesRef.current = [...nodesRef.current, newNode];
        setNodes((prev) => [...prev, newNode]);
        setSelectedNodeIds(new Set([id]));
        setSelectedConnectionId(null);
        setDialogNodeId(id);
    }, []);

    const createAudioFileNode = useCallback(async (file: File, position: Position) => {
        const audio = await uploadMediaFile(file, "audio");
        const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Audio];
        const id = `audio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const newNode: CanvasNodeData = {
            id,
            type: CanvasNodeType.Audio,
            title: generateNextNodeTitle(CanvasNodeType.Audio, nodesRef.current),
            position: { x: position.x - spec.width / 2, y: position.y - spec.height / 2 },
            width: spec.width,
            height: spec.height,
            metadata: audioMetadata(audio),
        };
        nodesRef.current = [...nodesRef.current, newNode];
        setNodes((prev) => [...prev, newNode]);
        setSelectedNodeIds(new Set([id]));
        setSelectedConnectionId(null);
    }, []);

    const createTextNodeFromClipboard = useCallback(
        (text: string) => {
            const trimmed = text.trim();
            if (!trimmed) return false;

            const title = generateNextNodeTitle(CanvasNodeType.Text, nodesRef.current);
            const node = createCanvasNode(CanvasNodeType.Text, getCanvasCenter(), { content: trimmed, status: NODE_STATUS_SUCCESS }, title);

            nodesRef.current = [...nodesRef.current, node];
            setNodes((prev) => [...prev, node]);
            setSelectedNodeIds(new Set([node.id]));
            setSelectedConnectionId(null);
            setContextMenu(null);
            setDialogNodeId(node.id);
            return true;
        },
        [getCanvasCenter],
    );

    const pasteSystemClipboard = useCallback(async () => {
        if (!navigator.clipboard) return;

        const items = await navigator.clipboard.read();
        const imageItem = items.find((item) => item.types.some((type) => type.startsWith("image/")));
        if (imageItem) {
            const imageType = imageItem.types.find((type) => type.startsWith("image/"));
            if (!imageType) return;
            const blob = await imageItem.getType(imageType);
            const file = new File([blob], "clipboard-image.png", { type: imageType });
            void createImageFileNode(file, getCanvasCenter());
            message.success(t("canvas.projectPage.clipboardImageAdded"));
            return;
        }

        const text = await navigator.clipboard.readText();
        if (createTextNodeFromClipboard(text)) message.success(t("canvas.projectPage.clipboardTextAdded"));
    }, [createImageFileNode, createTextNodeFromClipboard, getCanvasCenter, message, t]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target instanceof Element ? event.target : null;
            if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || target?.closest("[contenteditable='true'],[data-canvas-no-zoom],[data-canvas-shortcuts-ignore]")) return;

            const key = event.key.toLowerCase();
            const isModifierShortcut = event.metaKey || event.ctrlKey;

            if (isModifierShortcut && key === "c" && window.getSelection()?.toString()) return;

            if (isModifierShortcut && !event.altKey && key === "z") {
                event.preventDefault();
                if (event.shiftKey) redoCanvas();
                else undoCanvas();
                return;
            }

            if (isModifierShortcut && !event.altKey && key === "y") {
                event.preventDefault();
                redoCanvas();
                return;
            }

            if (isModifierShortcut && !event.altKey && key === "a") {
                event.preventDefault();
                setSelectedNodeIds(new Set(nodesRef.current.map((node) => node.id)));
                setSelectedConnectionId(null);
                setContextMenu(null);
                setSelectionBox(null);
                return;
            }

            if (isModifierShortcut && !event.altKey && key === "g") {
                event.preventDefault();
                if (event.shiftKey) {
                    ungroupSelected();
                } else {
                    groupSelectedNodes();
                }
                return;
            }

            if (isModifierShortcut && !event.altKey && key === "c") {
                event.preventDefault();
                copySelectedNodes();
                return;
            }

            if (isModifierShortcut && !event.altKey && key === "v") {
                event.preventDefault();
                if (!pasteCopiedNodes()) void pasteSystemClipboard();
                return;
            }

            if (event.key === "Delete" || event.key === "Backspace") {
                if (selectedNodeIdsRef.current.size) {
                    deleteNodes(new Set(selectedNodeIdsRef.current));
                } else if (selectedConnectionId) {
                    deleteConnection(selectedConnectionId);
                }
            }

            if (event.key === "Escape") {
                setSelectedNodeIds(new Set());
                setSelectedConnectionId(null);
                setContextMenu(null);
                setNodeCreatePosition(null);
                setSelectionBox(null);
                setConnecting(null);
                setHoveredNodeId(null);
                setToolbarNodeId(null);
                setDialogNodeId(null);
                setInfoNodeId(null);
                setCropNodeId(null);
                setMaskEditNodeId(null);
                setPendingConnectionCreate(null);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [copySelectedNodes, deleteConnection, deleteNodes, pasteCopiedNodes, pasteSystemClipboard, redoCanvas, selectedConnectionId, setConnecting, undoCanvas]);

    const handleConnectStart = useCallback(
        (event: ReactMouseEvent | React.PointerEvent, nodeId: string, handleType: "source" | "target") => {
            event.stopPropagation();
            setMouseWorld(screenToCanvas(event.clientX, event.clientY));
            setConnecting({ nodeId, handleType });
            connectionTargetNodeIdRef.current = null;
            setConnectionTargetNodeId(null);
            setSelectedConnectionId(null);
        },
        [screenToCanvas, setConnecting],
    );

    const handleConnectClick = useCallback(
        (event: ReactMouseEvent, nodeId: string, handleType: "source") => {
            event.stopPropagation();
            const node = nodeById.get(nodeId);
            if (!node) return;
            const pos = { x: node.position.x + node.width + 48, y: node.position.y + node.height / 2 - 40 };
            setPendingConnectionCreate({
                connection: { nodeId, handleType },
                position: pos,
                sourceNodeIds: [nodeId],
            });
        },
        [nodeById],
    );

    const handleMultiSelectClickPlus = useCallback(
        (position: Position, primaryNodeId: string, sourceNodeIds: string[]) => {
            setPendingConnectionCreate({
                connection: { nodeId: primaryNodeId, handleType: "source" },
                position,
                sourceNodeIds,
            });
        },
        [],
    );

    const resizingNodeIdRef = useRef<string | null>(null);

    const handleNodeResize = useCallback((nodeId: string, width: number, height: number, position?: Position) => {
        resizingNodeIdRef.current = nodeId;
        setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, width, height, position: position || node.position } : node)));
    }, []);

    const handleNodeResizeStart = useCallback(() => {
        setIsNodeResizing(true);
    }, []);
    const handleNodeResizeEnd = useCallback(() => {
        setIsNodeResizing(false);
        const resizedId = resizingNodeIdRef.current;
        resizingNodeIdRef.current = null;
        if (resizedId) {
            const resizedNode = nodesRef.current.find((n) => n.id === resizedId);
            if (resizedNode?.type === CanvasNodeType.Group) {
                setNodes((prev) => syncGroupMembershipAfterTransform(resizedId, prev));
            }
        }
    }, []);

    const toggleNodeFreeResize = useCallback((nodeId: string) => {
        setNodes((prev) =>
            prev.map((node) => {
                if (node.id !== nodeId) return node;
                const freeResize = !node.metadata?.freeResize;
                if (freeResize || node.type !== CanvasNodeType.Image) return { ...node, metadata: { ...node.metadata, freeResize } };
                const ratio = (node.metadata?.naturalWidth || node.width) / (node.metadata?.naturalHeight || node.height || 1);
                const height = node.width / ratio;
                return { ...node, height, position: { x: node.position.x, y: node.position.y + node.height / 2 - height / 2 }, metadata: { ...node.metadata, freeResize } };
            }),
        );
    }, []);

    const handleNodeContentChange = useCallback((nodeId: string, content: string) => {
        setNodes((prev) =>
            prev.map((node) =>
                node.id === nodeId
                    ? { ...node, metadata: { ...node.metadata, content, texts: node.metadata?.texts?.map((text) => (text.id === node.metadata?.primaryTextId ? { ...text, content } : text)) } }
                    : node,
            ),
        );
    }, []);

    const handleNodeTitleChange = useCallback((nodeId: string, title: string) => {
        setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, title } : node)));
    }, []);

    const handleNodeEditingTitleChange = useCallback((nodeId: string, isEditing: boolean) => {
        setEditingTitleNodeId((current) => {
            const next = isEditing ? nodeId : null;
            return current === next ? current : next;
        });
    }, []);

    const toggleBatchExpanded = useCallback((nodeId: string) => {
        setExpandedBatchNodeIds((current) => {
            const next = new Set(current);
            if (next.has(nodeId)) next.delete(nodeId);
            else next.add(nodeId);
            return next;
        });
    }, []);

    const setBatchPrimary = useCallback((nodeId: string, itemId: string) => {
        setNodes((prev) =>
            prev.map((node) => {
                if (node.id !== nodeId) return node;
                if (node.type === CanvasNodeType.Text) {
                    const text = node.metadata?.texts?.find((item) => item.id === itemId);
                    return text?.content ? { ...node, metadata: { ...node.metadata, content: text.content, primaryTextId: text.id } } : node;
                }
                const image = node.metadata?.images?.find((item) => item.id === itemId);
                if (!image?.content) return node;
                const shouldLockFrame = Boolean(
                    node.metadata?.freeResize ||
                    isAspectRatioClose(node.width, node.height, image.naturalWidth, image.naturalHeight)
                );
                const edge = Math.max(node.width, node.height, CANVAS_NODE_MAX_BOUND);
                const size = shouldLockFrame ? { width: node.width, height: node.height } : fitNodeSize(image.naturalWidth, image.naturalHeight, edge, edge);
                return {
                    ...node,
                    ...(shouldLockFrame ? {} : {
                        position: { x: node.position.x + node.width / 2 - size.width / 2, y: node.position.y + node.height / 2 - size.height / 2 },
                        ...size,
                    }),
                    metadata: {
                        ...node.metadata,
                        content: image.content,
                        storageKey: image.storageKey,
                        naturalWidth: image.naturalWidth,
                        naturalHeight: image.naturalHeight,
                        bytes: image.bytes,
                        mimeType: image.mimeType,
                        primaryImageId: image.id,
                        ...(image.seed !== undefined ? { seed: image.seed } : {}),
                    },
                };
            }),
        );
    }, []);

    const duplicateBatchImage = useCallback((node: CanvasNodeData, imageId: string) => {
        const image = node.metadata?.images?.find((item) => item.id === imageId);
        if (!image?.content) return;
        const id = nanoid();
        const edge = Math.max(node.width, node.height);
        const size = fitNodeSize(image.naturalWidth, image.naturalHeight, edge, edge);
        const copy: CanvasNodeData = {
            id,
            type: CanvasNodeType.Image,
            title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
            position: { x: node.position.x + node.width * 2 + 96, y: node.position.y + node.height / 2 - size.height / 2 },
            ...size,
            metadata: {
                content: image.content,
                storageKey: image.storageKey,
                naturalWidth: image.naturalWidth,
                naturalHeight: image.naturalHeight,
                bytes: image.bytes,
                mimeType: image.mimeType,
                status: NODE_STATUS_SUCCESS,
                prompt: node.metadata?.prompt,
                generationType: node.metadata?.generationType,
                model: node.metadata?.model,
                size: node.metadata?.size,
                quality: node.metadata?.quality,
                ...(image.seed !== undefined ? { seed: image.seed } : {}),
                background: node.metadata?.background,
                references: node.metadata?.references ? [...node.metadata.references] : undefined,
            },
        };
        const parentConnections = duplicateIncomingConnections(node.id, id, connectionsRef.current, nodesRef.current);
        setNodes((prev) => [...prev, copy]);
        if (parentConnections.length) {
            connectionsRef.current = [...connectionsRef.current, ...parentConnections];
            setConnections((prev) => [...prev, ...parentConnections]);
        }
        setSelectedNodeIds(new Set([id]));
        setSelectedConnectionId(null);
        setDialogNodeId(id);
    }, []);

    const handleSplitBatchImages = useCallback(
        (node: CanvasNodeData) => {
            setContextMenu(null);
            const images = node.metadata?.images || [];
            if (images.length <= 1) return;
            const allSuccess = images.every((img) => img.status === NODE_STATUS_SUCCESS && Boolean(img.content));
            if (!allSuccess) {
                message.warning(t("canvas.node.batchSplitNotReady"));
                return;
            }

            modal.confirm({
                title: t("canvas.node.confirmSplitTitle"),
                content: t("canvas.node.confirmSplitBatchContent", { count: images.length }),
                okText: t("common.confirm"),
                cancelText: t("common.cancel"),
                centered: true,
                onOk: () => {
                    const startX = node.position.x + node.width + 96;
                    const gap = 24;
                    const accumulated = [...nodesRef.current];
                    const newNodes: CanvasNodeData[] = images.map((img, index) => {
                        const childId = nanoid();
                        const childTitle = generateNextNodeTitle(CanvasNodeType.Image, accumulated);
                        const childNode: CanvasNodeData = {
                            id: childId,
                            type: CanvasNodeType.Image,
                            title: childTitle,
                            position: {
                                x: startX,
                                y: node.position.y + index * (node.height + gap),
                            },
                            width: node.width,
                            height: node.height,
                            metadata: {
                                content: img.content,
                                storageKey: img.storageKey,
                                naturalWidth: img.naturalWidth,
                                naturalHeight: img.naturalHeight,
                                bytes: img.bytes,
                                mimeType: img.mimeType,
                                status: NODE_STATUS_SUCCESS,
                                prompt: node.metadata?.prompt,
                                generationType: node.metadata?.generationType,
                                model: node.metadata?.model,
                                size: node.metadata?.size,
                                quality: node.metadata?.quality,
                                ...(img.seed !== undefined ? { seed: img.seed } : node.metadata?.seed !== undefined ? { seed: node.metadata.seed } : {}),
                                channelId: node.metadata?.channelId,
                                workflowId: node.metadata?.workflowId,
                                effectivePrompt: node.metadata?.effectivePrompt,
                                background: node.metadata?.background,
                            },
                        };
                        accumulated.push(childNode);
                        return childNode;
                    });

                    setNodes((prev) => [...prev, ...newNodes]);
                    setSelectedNodeIds(new Set([node.id]));
                    setSelectedConnectionId(null);
                },
            });
        },
        [message, modal, t],
    );

    const handleNodePromptChange = useCallback((nodeId: string, prompt: string) => {
        setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, prompt, composerContent: undefined } } : node)));
    }, []);

    const handleConfigNodeChange = useCallback((nodeId: string, patch: Partial<CanvasNodeData["metadata"]>) => {
        setNodes((prev) => prev.map((node) => (node.id === nodeId ? applyNodeConfigPatch(node, patch) : node)));
    }, []);

    const downloadNodeImage = useCallback(async (node: CanvasNodeData) => {
        if ((node.type !== CanvasNodeType.Image && node.type !== CanvasNodeType.Video && node.type !== CanvasNodeType.Audio) || !node.metadata?.content) return;
        const projectName = safeFileName(currentProject?.title?.trim() || t("canvas.title"));
        const titleOrType = safeFileName(node.title?.trim() || node.type);
        const shortId = node.id.slice(0, 4);
        const ext = node.type === CanvasNodeType.Video ? "mp4" : node.type === CanvasNodeType.Audio ? audioExtension(node.metadata.mimeType) : imageExtension(node.metadata.content);
        const filename = `${projectName}_${titleOrType}_${shortId}.${ext}`;
        const contentUrl = node.metadata.content;

        try {
            if (contentUrl.startsWith("data:")) {
                saveAs(contentUrl, filename);
                return;
            }
            const res = await fetch(contentUrl);
            if (!res.ok) throw new Error("fetch failed");
            const blob = await res.blob();
            saveAs(blob, filename);
        } catch {
            saveAs(contentUrl, filename);
        }
    }, [currentProject?.title, t]);

    const downloadBatchImage = useCallback(async (node: CanvasNodeData, imageId: string) => {
        const image = node.metadata?.images?.find((item) => item.id === imageId);
        if (!image?.content) return;
        const projectName = safeFileName(currentProject?.title?.trim() || t("canvas.title"));
        const titleOrType = safeFileName(node.title?.trim() || "image");
        const shortId = image.id.slice(0, 4);
        const filename = `${projectName}_${titleOrType}_${shortId}.${imageExtension(image.content)}`;
        const contentUrl = image.content;

        try {
            if (contentUrl.startsWith("data:")) {
                saveAs(contentUrl, filename);
                return;
            }
            const res = await fetch(contentUrl);
            if (!res.ok) throw new Error("fetch failed");
            const blob = await res.blob();
            saveAs(blob, filename);
        } catch {
            saveAs(contentUrl, filename);
        }
    }, [currentProject?.title, t]);

    const captureVideoNodeFrame = useCallback(
        async (nodeId: string, position: VideoFramePosition) => {
            setContextMenu(null);
            const node = nodesRef.current.find((item) => item.id === nodeId);
            const video = Array.from(containerRef.current!.querySelectorAll<HTMLVideoElement>("video[data-canvas-video]")).find((item) => item.dataset.canvasVideo === nodeId);
            if (node?.type !== CanvasNodeType.Video || !node.metadata?.content || !video) return message.error(t("canvas.videoFrames.failed"));
            try {
                const image = await uploadImage(await captureVideoFrame(node.metadata.content, position, video.currentTime));
                const size = fitNodeSize(image.width, image.height, VIDEO_NODE_MAX_WIDTH, VIDEO_NODE_MAX_HEIGHT);
                const id = nanoid();
                const x = node.position.x + node.width + 96;
                let y = node.position.y + node.height / 2 - size.height / 2;
                while (nodesRef.current.some((item) => item.id !== node.id && item.position.x < x + size.width && item.position.x + item.width > x && item.position.y < y + size.height && item.position.y + item.height > y)) y += size.height + 24;
                const child: CanvasNodeData = {
                    id,
                    type: CanvasNodeType.Image,
                    title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
                    position: { x, y },
                    ...size,
                    metadata: imageMetadata(image),
                };
                setNodes((prev) => [...prev, child]);
                setConnections((prev) => [...prev, { id: nanoid(), fromNodeId: node.id, toNodeId: id, kind: "lineage" }]);
                setSelectedNodeIds(new Set([id]));
                setSelectedConnectionId(null);
                setDialogNodeId(id);
                message.success(t("canvas.videoFrames.captured"));
            } catch {
                message.error(t("canvas.videoFrames.failed"));
            }
        },
        [message, t],
    );

    const handleSeparateAudio = useCallback(
        async (node: CanvasNodeData) => {
            if (node.type !== CanvasNodeType.Video || !node.metadata?.content) {
                message.warning(t("canvas.videoAudio.noVideo"));
                return;
            }
            const hideLoading = message.loading(t("canvas.videoAudio.separating"), 0);
            try {
                const wavBlob = await extractAudioFromVideo(node.metadata.content, node.metadata.storageKey);
                const audio = await uploadMediaFile(wavBlob, "audio");
                const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Audio];
                const id = `audio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const x = node.position.x + node.width + 96;
                let y = node.position.y + node.height / 2 - spec.height / 2;
                while (
                    nodesRef.current.some(
                        (item) => item.id !== node.id && item.position.x < x + spec.width && item.position.x + item.width > x && item.position.y < y + spec.height && item.position.y + item.height > y,
                    )
                ) {
                    y += spec.height + 24;
                }
                const child: CanvasNodeData = {
                    id,
                    type: CanvasNodeType.Audio,
                    title: generateNextNodeTitle(CanvasNodeType.Audio, nodesRef.current),
                    position: { x, y },
                    width: spec.width,
                    height: spec.height,
                    metadata: audioMetadata(audio),
                };
                setNodes((prev) => [...prev, child]);
                setSelectedNodeIds(new Set([id]));
                setSelectedConnectionId(null);
                setDialogNodeId(id);
                message.success(t("canvas.videoAudio.separated"));
            } catch (error) {
                if (error instanceof Error && error.message === "NO_AUDIO_TRACK") {
                    message.warning(t("canvas.videoAudio.noAudioTrack"));
                } else {
                    message.error(t("canvas.videoAudio.separateFailed"));
                }
            } finally {
                hideLoading();
            }
        },
        [message, t],
    );

    const handleOpenDepthVideoModal = useCallback(
        (node: CanvasNodeData) => {
            setToolbarNodeId(null);
            setHoveredNodeId(null);
            setContextMenu(null);

            if (node.type !== CanvasNodeType.Video || !node.metadata?.content) {
                message.warning(t("canvas.depthVideo.noVideo") || "请选择已包含有效视频的视频节点");
                return;
            }

            setDepthVideoNode(node);
        },
        [message, t],
    );

    const handleExecuteDepthVideo = useCallback(
        async (node: CanvasNodeData, options: { channelId: string; workflowId: string }) => {
            const { channelId, workflowId } = options;
            const channel = effectiveConfig.channels?.find((c) => c.id === channelId) || effectiveConfig.channels?.[0];
            if (!channel) {
                message.error(t("canvas.depthVideo.noChannel") || "未找到可用的 ComfyUI 渠道");
                return;
            }

            const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Video];
            const childId = nanoid();
            const x = node.position.x + node.width + 96;
            let y = node.position.y;
            while (
                nodesRef.current.some(
                    (item) => item.id !== node.id && item.position.x < x + (node.width || spec.width) && item.position.x + item.width > x && item.position.y < y + (node.height || spec.height) && item.position.y + item.height > y,
                )
            ) {
                y += (node.height || spec.height) + 24;
            }

            const newVideoNode: CanvasNodeData = {
                id: childId,
                type: CanvasNodeType.Video,
                title: generateNextNodeTitle(CanvasNodeType.Video, nodesRef.current),
                position: { x, y },
                width: node.width || spec.width,
                height: node.height || spec.height,
                metadata: {
                    status: NODE_STATUS_LOADING,
                    prompt: "",
                    effectivePrompt: "",
                    channelId,
                    workflowId,
                    videoMode: "omni",
                    supportedTools: node.metadata?.supportedTools || { faceRefine: true, depthVideo: true },
                    generationReferences: snapshotVideoToolInputs(node),
                    generationOriginNodeId: node.id,
                    content: undefined,
                    storageKey: undefined,
                    jobId: undefined,
                    isTimeout: undefined,
                    errorDetails: undefined,
                },
            };

            const newConnection: CanvasConnection = {
                id: nanoid(),
                fromNodeId: node.id,
                toNodeId: childId,
                kind: "lineage",
            };

            const nextNodes = [...nodesRef.current, newVideoNode];
            const nextConnections = [...connectionsRef.current, newConnection];
            nodesRef.current = nextNodes;
            connectionsRef.current = nextConnections;

            setNodes(nextNodes);
            setConnections(nextConnections);
            setSelectedNodeIds(new Set([childId]));
            setSelectedConnectionId(null);
            focusNode(childId);

            message.loading({ content: t("canvas.depthVideo.converting") || "正在提取视频时序深度...", key: `depth-video-${childId}`, duration: 2 });
            await generateNodeRef.current?.(childId, "video", "", "repeat");
        },
        [effectiveConfig, focusNode, message, t],
    );

    const saveNodeAsset = useCallback(
        async (node: CanvasNodeData) => {
            if (node.type === CanvasNodeType.Text) {
                const content = node.metadata?.content?.trim();
                if (!content) return message.error(t("canvas.projectPage.noTextToSave"));
                addAsset({ kind: "text", title: node.metadata?.prompt?.slice(0, 24) || t("canvas.projectPage.canvasText"), coverUrl: "", tags: [], source: "Canvas", data: { content }, metadata: { source: "canvas", nodeId: node.id } });
                message.success(t("common.addedToAssets"));
                return;
            }
            if (node.type === CanvasNodeType.Video) {
                if (!node.metadata?.content) return message.error(t("canvas.projectPage.noVideoToSave"));
                addAsset({
                    kind: "video",
                    title: node.metadata?.prompt?.slice(0, 24) || t("canvas.projectPage.canvasVideo"),
                    coverUrl: "",
                    tags: [],
                    source: "Canvas",
                    data: { url: node.metadata.content, storageKey: node.metadata.storageKey, width: node.width, height: node.height, bytes: node.metadata.bytes || 0, mimeType: node.metadata.mimeType || "video/mp4" },
                    metadata: { source: "canvas", nodeId: node.id, prompt: node.metadata?.prompt },
                });
                message.success(t("common.addedToAssets"));
                return;
            }
            if (node.type === CanvasNodeType.Audio) {
                if (!node.metadata?.content) return message.error(t("canvas.projectPage.noAudioToSave", "没有可保存的音频"));
                addAsset({
                    kind: "audio",
                    title: node.metadata?.prompt?.slice(0, 24) || t("canvas.projectPage.canvasAudio", "画布音频"),
                    coverUrl: "",
                    tags: [],
                    source: "Canvas",
                    data: {
                        url: node.metadata.content,
                        storageKey: node.metadata.storageKey,
                        durationMs: node.metadata.durationMs,
                        bytes: node.metadata.bytes || 0,
                        mimeType: node.metadata.mimeType || "audio/mpeg",
                    },
                    metadata: { source: "canvas", nodeId: node.id, prompt: node.metadata?.prompt },
                });
                message.success(t("common.addedToAssets"));
                return;
            }
            if (!node.metadata?.content) return message.error(t("canvas.projectPage.noImageToSave"));
            const dataUrl = node.metadata.storageKey ? "" : node.metadata.content;
            addAsset({
                kind: "image",
                title: node.metadata?.prompt?.slice(0, 24) || t("canvas.projectPage.canvasImage"),
                coverUrl: node.metadata.content,
                tags: [],
                source: "Canvas",
                data: {
                    dataUrl,
                    storageKey: node.metadata.storageKey,
                    width: node.metadata.naturalWidth || node.width,
                    height: node.metadata.naturalHeight || node.height,
                    bytes: node.metadata.bytes || getDataUrlByteSize(dataUrl),
                    mimeType: node.metadata.mimeType || "image/png",
                },
                metadata: { source: "canvas", nodeId: node.id, prompt: node.metadata?.prompt },
            });
            message.success(t("common.addedToAssets"));
        },
        [addAsset, message, t],
    );

    const createImageReversePromptNodes = useCallback(
        (node: CanvasNodeData) => {
            if (node.type !== CanvasNodeType.Image || !node.metadata?.content) {
                message.warning(t("canvas.projectPage.emptyReverse"));
                return;
            }

            const gap = 96;
            const textSpec = NODE_DEFAULT_SIZE[CanvasNodeType.Text];
            const configSpec = NODE_DEFAULT_SIZE[CanvasNodeType.Config];
            const centerY = node.position.y + node.height / 2;
            const textTitle = generateNextNodeTitle(CanvasNodeType.Text, nodesRef.current);
            const textNode = createCanvasNode(CanvasNodeType.Text, { x: node.position.x + node.width + gap + textSpec.width / 2, y: centerY }, { content: t("canvas.projectPage.reversePreset"), prompt: t("canvas.projectPage.reversePreset"), status: NODE_STATUS_SUCCESS, fontSize: 14 }, textTitle);
            const configTitle = generateNextNodeTitle(CanvasNodeType.Config, [...nodesRef.current, textNode]);
            const configNode = createCanvasNode(
                CanvasNodeType.Config,
                { x: textNode.position.x + textNode.width + gap + configSpec.width / 2, y: centerY },
                {
                    generationMode: "text",
                    model: effectiveConfig.textModel || effectiveConfig.model || defaultConfig.textModel,
                    count: 1,
                    composerContent: t("canvas.reverseComposer", { imageId: node.id, textId: textNode.id }),
                },
                configTitle,
            );

            setNodes((prev) => [...prev, textNode, configNode]);
            setConnections((prev) => [...prev, { id: nanoid(), fromNodeId: node.id, toNodeId: configNode.id, kind: "input" }, { id: nanoid(), fromNodeId: textNode.id, toNodeId: configNode.id, kind: "input" }]);
            setSelectedNodeIds(new Set([configNode.id]));
            setSelectedConnectionId(null);
            setDialogNodeId(configNode.id);
            setContextMenu(null);
        },
        [effectiveConfig.model, effectiveConfig.textModel, message, t],
    );

    const faceRefineUpstreamImages = useMemo(() => {
        if (!faceRefineNode) return [];
        const directImageNodes = connectionsRef.current
            .filter((conn) => conn.toNodeId === faceRefineNode.id && (conn.kind === "input" || conn.kind === "lineage"))
            .map((conn) => nodesRef.current.find((n) => n.id === conn.fromNodeId))
            .filter((n): n is CanvasNodeData => Boolean(n && n.type === CanvasNodeType.Image && n.metadata?.content));

        const lineageParentNodes = connectionsRef.current
            .filter((conn) => conn.toNodeId === faceRefineNode.id && conn.kind === "lineage")
            .map((conn) => nodesRef.current.find((n) => n.id === conn.fromNodeId))
            .filter((n): n is CanvasNodeData => Boolean(n));

        const parentImageNodes: CanvasNodeData[] = [];
        for (const parent of lineageParentNodes) {
            const imgs = connectionsRef.current
                .filter((conn) => conn.toNodeId === parent.id && (conn.kind === "input" || conn.kind === "lineage"))
                .map((conn) => nodesRef.current.find((n) => n.id === conn.fromNodeId))
                .filter((n): n is CanvasNodeData => Boolean(n && n.type === CanvasNodeType.Image && n.metadata?.content));
            parentImageNodes.push(...imgs);
        }

        const seen = new Set<string>();
        const list: CanvasNodeData[] = [];
        for (const img of [...directImageNodes, ...parentImageNodes]) {
            if (!seen.has(img.id)) {
                seen.add(img.id);
                list.push(img);
            }
        }
        return list;
    }, [faceRefineNode]);

    const handleOpenFaceRefineModal = useCallback(
        (node: CanvasNodeData) => {
            setToolbarNodeId(null);
            setHoveredNodeId(null);
            setContextMenu(null);

            if (node.type !== CanvasNodeType.Video || !node.metadata?.content) {
                message.warning(t("canvas.depthVideo.noVideo"));
                return;
            }

            setFaceRefineNode(node);
        },
        [message, t],
    );

    const handleExecuteFaceRefine = useCallback(
        async (node: CanvasNodeData, options: { channelId: string; workflowId: string; prompt: string }) => {
            const { channelId, workflowId, prompt } = options;

            // 1. 直连到当前视频节点的图片节点
            const directImageNodes = connectionsRef.current
                .filter((conn) => conn.toNodeId === node.id && (conn.kind === "input" || conn.kind === "lineage"))
                .map((conn) => nodesRef.current.find((n) => n.id === conn.fromNodeId))
                .filter((n): n is CanvasNodeData => Boolean(n && n.type === CanvasNodeType.Image && n.metadata?.content));

            // 2. 当前视频的上游来源节点（如生成该视频的 ConfigNode）所连接的图片节点
            const lineageParentNodes = connectionsRef.current
                .filter((conn) => conn.toNodeId === node.id && conn.kind === "lineage")
                .map((conn) => nodesRef.current.find((n) => n.id === conn.fromNodeId))
                .filter((n): n is CanvasNodeData => Boolean(n));

            const parentImageNodes: CanvasNodeData[] = [];
            for (const parent of lineageParentNodes) {
                const imgs = connectionsRef.current
                    .filter((conn) => conn.toNodeId === parent.id && (conn.kind === "input" || conn.kind === "lineage"))
                    .map((conn) => nodesRef.current.find((n) => n.id === conn.fromNodeId))
                    .filter((n): n is CanvasNodeData => Boolean(n && n.type === CanvasNodeType.Image && n.metadata?.content));
                parentImageNodes.push(...imgs);
            }

            // 合并去重图片节点
            const seenImageNodeIds = new Set<string>();
            const upstreamImageNodes: CanvasNodeData[] = [];
            for (const img of [...directImageNodes, ...parentImageNodes]) {
                if (!seenImageNodeIds.has(img.id)) {
                    seenImageNodeIds.add(img.id);
                    upstreamImageNodes.push(img);
                }
            }

            const metadataReferences = Array.isArray(node.metadata?.references) ? node.metadata.references : [];
            const hasReferences = upstreamImageNodes.length > 0 || metadataReferences.length > 0;
            const isComplete = Boolean(hasReferences && prompt);
            const referenceImages: ReferenceImage[] = upstreamImageNodes.length
                ? upstreamImageNodes.map((image) => ({ id: image.id, name: image.title || "image.png", type: image.metadata?.mimeType || "image/png", dataUrl: image.metadata?.content || "", url: image.metadata?.content, storageKey: image.metadata?.storageKey }))
                : metadataReferences.map((url, index) => ({ id: `${node.id}-ref-${index}`, name: `ref_${index + 1}.png`, type: "image/png", dataUrl: url, url: url.startsWith("image:") ? undefined : url, storageKey: url.startsWith("image:") ? url : undefined }));

            const childId = nanoid();
            const childPos = { x: node.position.x + node.width + 96, y: node.position.y };

            const newVideoNode: CanvasNodeData = {
                id: childId,
                type: CanvasNodeType.Video,
                title: generateNextNodeTitle(CanvasNodeType.Video, nodesRef.current),
                position: childPos,
                width: node.width,
                height: node.height,
                metadata: {
                    status: isComplete ? NODE_STATUS_LOADING : undefined,
                    prompt,
                    effectivePrompt: prompt,
                    channelId,
                    workflowId,
                    videoMode: "omni",
                    supportedTools: node.metadata?.supportedTools || { faceRefine: true, depthVideo: true },
                    generationReferences: snapshotVideoToolInputs(node, referenceImages),
                    generationOriginNodeId: node.id,
                    content: undefined,
                    storageKey: undefined,
                    jobId: undefined,
                    isTimeout: undefined,
                    errorDetails: undefined,
                },
            };

            const newConnections: CanvasConnection[] = [
                { id: nanoid(), fromNodeId: node.id, toNodeId: childId, kind: "input" },
            ];
            for (const imgNode of upstreamImageNodes) {
                newConnections.push({ id: nanoid(), fromNodeId: imgNode.id, toNodeId: childId, kind: "input" });
            }

            const nextNodes = [...nodesRef.current, newVideoNode];
            const nextConnections = [...connectionsRef.current, ...newConnections];
            nodesRef.current = nextNodes;
            connectionsRef.current = nextConnections;

            setNodes(nextNodes);
            setConnections(nextConnections);
            setSelectedNodeIds(new Set([childId]));
            setSelectedConnectionId(null);
            focusNode(childId);

            if (!isComplete) {
                if (!prompt && !hasReferences) {
                    message.info(t("canvas.faceRefine.needReferenceAndPrompt"));
                } else if (!hasReferences) {
                    message.info(t("canvas.faceRefine.needReference"));
                } else {
                    message.info(t("canvas.faceRefine.needPrompt"));
                }
                setDialogNodeId(childId);
                return;
            }

            message.loading({ content: t("canvas.faceRefine.submitting"), key: `face-refine-${childId}`, duration: 2 });
            await generateNodeRef.current?.(childId, "video", prompt, "repeat");
        },
        [focusNode, message, t],
    );

    const cropImageNode = useCallback(async (node: CanvasNodeData, crop: CanvasImageCropRect) => {
        if (!node.metadata?.content) return;
        const cropped = await cropDataUrl(node.metadata.content, crop);
        const image = await uploadImage(cropped);
        const parentEdge = Math.max(node.width, node.height, CANVAS_NODE_MAX_BOUND);
        const size = fitNodeSize(image.width, image.height, parentEdge, parentEdge);
        const childId = nanoid();
        const child: CanvasNodeData = {
            id: childId,
            type: CanvasNodeType.Image,
            title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
            position: { x: node.position.x + node.width + 96, y: node.position.y },
            width: size.width,
            height: size.height,
            metadata: {
                ...imageMetadata(image),
                prompt: node.metadata?.prompt,
            },
        };
        setNodes((prev) => [...prev, child]);
        setConnections((prev) => [...prev, { id: nanoid(), fromNodeId: node.id, toNodeId: childId, kind: "lineage" }]);
        setSelectedNodeIds(new Set([childId]));
        setDialogNodeId(childId);
        setCropNodeId(null);
    }, []);

    const splitImageNode = useCallback(
        async (node: CanvasNodeData, params: CanvasImageSplitParams) => {
            if (!node.metadata?.content) return;
            setSplitNodeId(null);
            const pieces = await splitDataUrl(node.metadata.content, params);
            const gap = 16;
            const cellWidth = node.width / params.columns;
            const cellHeight = node.height / params.rows;
            const startX = node.position.x + node.width + 96;
            const startY = node.position.y;
            const accumulated = [...nodesRef.current];
            const childNodes: CanvasNodeData[] = [];
            for (const piece of pieces) {
                const image = await uploadImage(piece.dataUrl);
                const id = nanoid();
                const childPiece: CanvasNodeData = {
                    id,
                    type: CanvasNodeType.Image,
                    title: generateNextNodeTitle(CanvasNodeType.Image, accumulated),
                    position: { x: startX + piece.column * (cellWidth + gap), y: startY + piece.row * (cellHeight + gap) },
                    width: cellWidth,
                    height: cellHeight,
                    metadata: {
                        ...imageMetadata(image),
                        prompt: node.metadata?.prompt,
                    },
                };
                accumulated.push(childPiece);
                childNodes.push(childPiece);
            }
            setNodes((prev) => [...prev, ...childNodes]);
            setConnections((prev) => [...prev, ...childNodes.map((child) => ({ id: nanoid(), fromNodeId: node.id, toNodeId: child.id, kind: "lineage" }))]);
            setSelectedNodeIds(new Set(childNodes.map((child) => child.id)));
            setSelectedConnectionId(null);
            setDialogNodeId(null);
            message.success(t("canvas.projectPage.splitSuccess", { count: childNodes.length }));
        },
        [message, t],
    );

    const maskEditImageNode = useCallback(
        async (node: CanvasNodeData, payload: CanvasImageMaskEditPayload) => {
            if (!node.metadata?.content) return;
            const generationConfig = {
                ...buildGenerationConfig(effectiveConfig, node, "image"),
                count: "1",
                size: node.metadata?.size || "auto",
                ...(payload.model ? { model: payload.model, imageModel: payload.model } : {}),
                ...(payload.channelId ? { channelId: payload.channelId } : {}),
                ...(payload.workflowId ? { workflowId: payload.workflowId } : {}),
            };
            if (!isAiConfigReady(generationConfig, generationConfig.model)) {
                openConfigDialog(true);
                return;
            }
            const userPrompt = payload.prompt.trim();
            const prompt = userPrompt;
            const childId = nanoid();
            const source = { id: node.id, name: `${node.title || node.id}.png`, type: node.metadata.mimeType || "image/png", dataUrl: node.metadata.content, storageKey: node.metadata.storageKey };
            const generationMetadata = buildImageGenerationMetadata("edit", generationConfig, 1, [source]);
            setMaskEditNodeId(null);
            setNodes((prev) => [
                ...prev,
                {
                    id: childId,
                    type: CanvasNodeType.Image,
                    title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
                    position: { x: node.position.x + node.width + 96, y: node.position.y },
                    width: node.width,
                    height: node.height,
                    metadata: {
                        prompt,
                        status: NODE_STATUS_LOADING,
                        channelId: payload.channelId || node.metadata?.channelId,
                        workflowId: payload.workflowId || node.metadata?.workflowId,
                        ...generationMetadata,
                    },
                },
            ]);
            setConnections((prev) => [...prev, { id: nanoid(), fromNodeId: node.id, toNodeId: childId, kind: "input" }]);
            setSelectedNodeIds(new Set([childId]));
            setSelectedConnectionId(null);
            setDialogNodeId(childId);
            const controller = startGenerationRequest(childId, node.id, childId);
            try {
                const snapshot = await taskEngine.submitNodeTask({
                    nodeId: childId,
                    config: generationConfig,
                    prompt,
                    mode: "image",
                    references: [
                        { id: source.id, type: "image", dataUrl: source.dataUrl, url: source.url, width: source.width, height: source.height },
                        { id: `${node.id}-mask`, type: "mask", dataUrl: payload.maskDataUrl, name: "mask.png" },
                    ],
                    options: {
                        signal: controller.signal,
                        onProgress: (snap) => {
                            setNodes((prev) =>
                                updateNodeGenerationProgress(prev, childId, snap.phase, {
                                    progressPct: snap.progressPct,
                                    progressNodeClassType: snap.progressNode?.classType,
                                    progressNodeStep: snap.progressNode?.step,
                                    progressNodeSteps: snap.progressNode?.steps,
                                    queuePosition: snap.queuePosition,
                                    jobId: snap.jobId,
                                }),
                            );
                        },
                    },
                    metadata: {
                        nodeTitle: node.title,
                        nodeType: CanvasNodeType.Image,
                        modelName: generationConfig.model,
                        promptDigest: prompt.slice(0, 60),
                    },
                });
                const artifact = snapshot.artifacts?.find((a) => a.type === "image") || snapshot.artifacts?.[0];
                if (!artifact || !("url" in artifact) || !artifact.url) {
                    throw new Error(snapshot.error || t("canvas.projectPage.maskFailed"));
                }
                const uploaded = artifact.storageKey
                    ? {
                          url: artifact.url,
                          storageKey: artifact.storageKey,
                          width: artifact.width || 0,
                          height: artifact.height || 0,
                          bytes: 0,
                          mimeType: "image/png",
                      }
                    : await uploadImage(artifact.url);
                const size = fitNodeSize(uploaded.width, uploaded.height, node.width, node.height);
                setNodes((prev) => prev.map((item) => (item.id === childId ? { ...item, width: size.width, height: size.height, metadata: { ...item.metadata, ...imageMetadata(uploaded), prompt, ...generationMetadata } } : item)));
            } catch (error) {
                if (isGenerationCanceled(error)) return;
                const errorDetails = error instanceof Error ? error.message : t("canvas.projectPage.maskFailed");
                message.error(errorDetails);
                setNodes((prev) => prev.map((item) => (item.id === childId ? { ...item, metadata: { ...item.metadata, status: NODE_STATUS_ERROR, errorDetails } } : item)));
            } finally {
                finishGenerationRequest(childId, controller);
            }
        },
        [effectiveConfig, finishGenerationRequest, isAiConfigReady, message, openConfigDialog, startGenerationRequest, t],
    );

    const upscaleImageNode = useCallback(async (node: CanvasNodeData, params: CanvasImageUpscaleParams) => {
        if (!node.metadata?.content) return;
        setUpscaleNodeId(null);
        const upscaled = await upscaleDataUrl(node.metadata.content, params);
        const image = await uploadImage(upscaled);
        const parentEdge = Math.max(node.width, node.height, CANVAS_NODE_MAX_BOUND);
        const size = fitNodeSize(image.width, image.height, parentEdge, parentEdge);
        const childId = nanoid();
        const child: CanvasNodeData = {
            id: childId,
            type: CanvasNodeType.Image,
            title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
            position: { x: node.position.x + node.width + 96, y: node.position.y },
            width: size.width,
            height: size.height,
            metadata: {
                ...imageMetadata(image),
                prompt: node.metadata?.prompt,
            },
        };
        setNodes((prev) => [...prev, child]);
        setConnections((prev) => [...prev, { id: nanoid(), fromNodeId: node.id, toNodeId: childId, kind: "lineage" }]);
        setSelectedNodeIds(new Set([childId]));
        setDialogNodeId(childId);
    }, []);

    const handleFontSizeChange = useCallback((nodeId: string, fontSize: number) => {
        setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, fontSize } } : node)));
    }, []);

    const handleUploadRequest = useCallback((nodeId?: string, position?: Position) => {
        uploadTargetRef.current = { nodeId, position };
        imageInputRef.current?.click();
    }, []);

    const handleImageInputChange = useCallback(
        async (event: ReactChangeEvent<HTMLInputElement>) => {
            const files = Array.from(event.target.files || []).filter(
                (f) => f.type.startsWith("image/") || f.type.startsWith("video/") || isAudioFile(f),
            );
            if (!files.length) {
                uploadTargetRef.current = null;
                event.target.value = "";
                return;
            }

            const target = uploadTargetRef.current;
            const basePosition =
                target?.position ||
                screenToCanvas(
                    (containerRef.current?.getBoundingClientRect().left || 0) + size.width / 2,
                    (containerRef.current?.getBoundingClientRect().top || 0) + size.height / 2,
                );
            const STAGGER = 40; // Offset between multiple imported files.

            // When replacing a target node, use the first file as the replacement and create the rest nearby.
            if (target?.nodeId) {
                const [first, ...rest] = files;

                // Replace the target node with the first file.
                if (isAudioFile(first)) {
                    const audio = await uploadMediaFile(first, "audio");
                    const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Audio];
                    setNodes((prev) =>
                        prev.map((node) =>
                            node.id === target.nodeId
                                ? {
                                      ...node,
                                      type: CanvasNodeType.Audio,
                                      position: { x: node.position.x + node.width / 2 - spec.width / 2, y: node.position.y + node.height / 2 - spec.height / 2 },
                                      width: spec.width,
                                      height: spec.height,
                                      metadata: { ...node.metadata, ...audioMetadata(audio), errorDetails: undefined },
                                  }
                                : node,
                        ),
                    );
                    setSelectedNodeIds(new Set([target.nodeId]));
                    setSelectedConnectionId(null);
                } else if (first.type.startsWith("video/")) {
                    const video = await uploadMediaFile(first, "video");
                    const nextSize = fitNodeSize(video.width || 1280, video.height || 720, VIDEO_NODE_MAX_WIDTH, VIDEO_NODE_MAX_HEIGHT);
                    setNodes((prev) =>
                        prev.map((node) =>
                            node.id === target.nodeId
                                ? {
                                      ...node,
                                      type: CanvasNodeType.Video,
                                      position: { x: node.position.x + node.width / 2 - nextSize.width / 2, y: node.position.y + node.height / 2 - nextSize.height / 2 },
                                      width: nextSize.width,
                                      height: nextSize.height,
                                      metadata: { ...node.metadata, ...videoMetadata(video), errorDetails: undefined },
                                  }
                                : node,
                        ),
                    );
                    setSelectedNodeIds(new Set([target.nodeId]));
                    setSelectedConnectionId(null);
                } else {
                    const image = await uploadImage(first);
                    const s = fitNodeSize(image.width, image.height);
                    setNodes((prev) =>
                        prev.map((node) =>
                            node.id === target.nodeId
                                ? {
                                      ...node,
                                      type: CanvasNodeType.Image,
                                      width: s.width,
                                      height: s.height,
                                      metadata: {
                                          ...node.metadata,
                                          ...imageMetadata(image),
                                          errorDetails: undefined,
                                          freeResize: false,
                                          images: undefined,
                                          generationType: undefined,
                                          model: undefined,
                                          size: undefined,
                                          quality: undefined,
                                          count: undefined,
                                          references: undefined,
                                          primaryImageId: undefined,
                                      },
                                  }
                                : node,
                        ),
                    );
                    setSelectedNodeIds(new Set([target.nodeId]));
                    setSelectedConnectionId(null);
                }

                // Create the remaining files near the target node.
                for (let i = 0; i < rest.length; i++) {
                    const offsetPos = { x: basePosition.x + (i + 1) * STAGGER, y: basePosition.y + (i + 1) * STAGGER };
                    const f = rest[i];
                    if (isAudioFile(f)) {
                        await createAudioFileNode(f, offsetPos);
                    } else if (f.type.startsWith("video/")) {
                        await createVideoFileNode(f, offsetPos);
                    } else {
                        await createImageFileNode(f, offsetPos);
                    }
                }
            } else {
                // Without a replacement target, create all files near the canvas center.
                for (let i = 0; i < files.length; i++) {
                    const offsetPos = { x: basePosition.x + i * STAGGER, y: basePosition.y + i * STAGGER };
                    const f = files[i];
                    if (isAudioFile(f)) {
                        await createAudioFileNode(f, offsetPos);
                    } else if (f.type.startsWith("video/")) {
                        await createVideoFileNode(f, offsetPos);
                    } else {
                        await createImageFileNode(f, offsetPos);
                    }
                }
            }

            uploadTargetRef.current = null;
            event.target.value = "";
        },
        [createAudioFileNode, createImageFileNode, createVideoFileNode, screenToCanvas, size.height, size.width],
    );

    const insertAssistantImage = useCallback(
        async (image: CanvasAssistantImage, targetPosition?: Position) => {
            const resolvedUrl = image.storageKey ? await resolveImageUrl(image.storageKey, image.dataUrl) : image.dataUrl;
            const storedImage = image.storageKey ? { url: resolvedUrl, storageKey: image.storageKey, width: 1, height: 1, bytes: 0, mimeType: "image/png" } : await uploadImage(image.dataUrl);
            const meta = storedImage.width === 1 && storedImage.height === 1 ? await readImageMeta(storedImage.url) : storedImage;
            const config = fitNodeSize(meta.width, meta.height);
            const center = targetPosition ?? screenToCanvas((containerRef.current?.getBoundingClientRect().left || 0) + size.width / 2, (containerRef.current?.getBoundingClientRect().top || 0) + size.height / 2);
            const id = `image-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const node: CanvasNodeData = {
                id,
                type: CanvasNodeType.Image,
                title: generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
                position: { x: center.x - config.width / 2, y: center.y - config.height / 2 },
                width: config.width,
                height: config.height,
                metadata: { ...imageMetadata({ ...storedImage, url: resolvedUrl, width: meta.width, height: meta.height }), prompt: image.prompt },
            };

            setNodes((prev) => [...prev, node]);
            setSelectedNodeIds(new Set([id]));
            setSelectedConnectionId(null);
            setDialogNodeId(id);
        },
        [screenToCanvas, size.height, size.width],
    );

    const insertAssistantText = useCallback(
        (text: string, title?: string, targetPosition?: Position) => {
            const center = targetPosition ?? screenToCanvas((containerRef.current?.getBoundingClientRect().left || 0) + size.width / 2, (containerRef.current?.getBoundingClientRect().top || 0) + size.height / 2);
            const nodeTitle = title || generateNextNodeTitle(CanvasNodeType.Text, nodesRef.current);
            const node = createCanvasNode(CanvasNodeType.Text, center, { content: text, status: NODE_STATUS_SUCCESS }, nodeTitle);

            nodesRef.current = [...nodesRef.current, node];
            setNodes((prev) => [...prev, node]);
            setSelectedNodeIds(new Set([node.id]));
            setSelectedConnectionId(null);
        },
        [screenToCanvas, size.height, size.width],
    );

    const handleAssetInsert = useCallback(
        async (payload: InsertAssetPayload, targetPosition?: Position) => {
            if (payload.kind === "text") {
                insertAssistantText(payload.content, undefined, targetPosition);
            } else if (payload.kind === "video") {
                const resolvedUrl = payload.storageKey ? await resolveMediaUrl(payload.storageKey, payload.url) : payload.url;
                const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Video];
                const center = targetPosition ?? screenToCanvas((containerRef.current?.getBoundingClientRect().left || 0) + size.width / 2, (containerRef.current?.getBoundingClientRect().top || 0) + size.height / 2);
                const id = `video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const nextSize = fitNodeSize(payload.width || spec.width, payload.height || spec.height, VIDEO_NODE_MAX_WIDTH, VIDEO_NODE_MAX_HEIGHT);
                setNodes((prev) => [
                    ...prev,
                    {
                        id,
                        type: CanvasNodeType.Video,
                        title: generateNextNodeTitle(CanvasNodeType.Video, nodesRef.current),
                        position: { x: center.x - nextSize.width / 2, y: center.y - nextSize.height / 2 },
                        width: nextSize.width,
                        height: nextSize.height,
                        metadata: { content: resolvedUrl, storageKey: payload.storageKey, status: NODE_STATUS_SUCCESS, naturalWidth: payload.width, naturalHeight: payload.height },
                    },
                ]);
                setSelectedNodeIds(new Set([id]));
                setSelectedConnectionId(null);
                setDialogNodeId(id);
            } else if (payload.kind === "audio") {
                const resolvedUrl = payload.storageKey ? await resolveMediaUrl(payload.storageKey, payload.url) : payload.url;
                const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Audio];
                const center = targetPosition ?? screenToCanvas((containerRef.current?.getBoundingClientRect().left || 0) + size.width / 2, (containerRef.current?.getBoundingClientRect().top || 0) + size.height / 2);
                const id = `audio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const mimeType = resolveAudioMimeType(resolvedUrl);
                setNodes((prev) => [
                    ...prev,
                    {
                        id,
                        type: CanvasNodeType.Audio,
                        title: payload.title || generateNextNodeTitle(CanvasNodeType.Audio, nodesRef.current),
                        position: { x: center.x - spec.width / 2, y: center.y - spec.height / 2 },
                        width: spec.width,
                        height: spec.height,
                        metadata: audioMetadata({
                            url: resolvedUrl,
                            storageKey: payload.storageKey || "",
                            bytes: 0,
                            mimeType,
                            durationMs: payload.durationMs,
                            ...(payload.metadata || {}),
                        }),
                    },
                ]);
                setSelectedNodeIds(new Set([id]));
                setSelectedConnectionId(null);
                setDialogNodeId(id);
            } else {
                // 预设资产可携带提示词（服装关键词 / 发型描述），优先作为节点 prompt 与标题
                const prompt = payload.promptText?.trim() || payload.title;
                await insertAssistantImage({ id: `asset-${Date.now()}`, prompt, dataUrl: payload.dataUrl, storageKey: payload.storageKey }, targetPosition);
            }
            setAssetPickerOpen(false);
        },
        [insertAssistantImage, insertAssistantText, screenToCanvas, size.height, size.width],
    );

    const handleDrop = useCallback(
        async (event: ReactDragEvent<HTMLDivElement>) => {
            event.preventDefault();
            const assetJson = event.dataTransfer.getData("application/infinite-canvas-asset");
            if (assetJson) {
                try {
                    const raw = JSON.parse(assetJson);
                    const payload: InsertAssetPayload =
                        raw.kind === "image" && raw.data
                            ? { kind: "image", dataUrl: raw.data.dataUrl, storageKey: raw.data.storageKey, title: raw.title }
                            : raw.kind === "video" && raw.data
                              ? { kind: "video", url: raw.data.url, storageKey: raw.data.storageKey, title: raw.title, width: raw.data.width, height: raw.data.height }
                              : raw.kind === "audio" && raw.data
                                ? { kind: "audio", url: raw.data.url, storageKey: raw.data.storageKey, title: raw.title, durationMs: raw.data.durationMs }
                                : raw.kind === "text" && raw.data
                                  ? { kind: "text", content: raw.data.content, title: raw.title }
                                  : (raw as InsertAssetPayload);
                    const dropPos = screenToCanvas(event.clientX, event.clientY);
                    await handleAssetInsert(payload, dropPos);
                    return;
                } catch (e) {
                    console.error("Failed to parse dropped asset:", e);
                }
            }

            const files = Array.from(event.dataTransfer.files).filter(
                (item) => item.type.startsWith("image/") || item.type.startsWith("video/") || isAudioFile(item),
            );
            if (!files.length) return;

            const basePos = screenToCanvas(event.clientX, event.clientY);
            const STAGGER = 40;
            for (let i = 0; i < files.length; i++) {
                const pos = { x: basePos.x + i * STAGGER, y: basePos.y + i * STAGGER };
                const f = files[i];
                if (isAudioFile(f)) {
                    await createAudioFileNode(f, pos);
                } else if (f.type.startsWith("video/")) {
                    await createVideoFileNode(f, pos);
                } else {
                    await createImageFileNode(f, pos);
                }
            }
        },
        [createAudioFileNode, createImageFileNode, createVideoFileNode, handleAssetInsert, screenToCanvas],
    );

    const startTitleEditing = useCallback(() => {
        setTitleDraft(currentProject?.title || t("canvas.projectPage.untitledCanvas"));
        setTitleEditing(true);
    }, [currentProject?.title, t]);

    const finishTitleEditing = useCallback(() => {
        const nextTitle = titleDraft.trim();
        if (nextTitle) renameProject(projectId, nextTitle);
        setTitleEditing(false);
    }, [projectId, renameProject, titleDraft]);

    const preventCanvasContextMenu = useCallback((event: ReactMouseEvent) => {
        if ((event.target as HTMLElement).closest("[data-node-id]")) return;
        event.preventDefault();
        setContextMenu(null);
    }, []);

    const handleGenerateNode = useCallback(
        async (nodeId: string, mode: CanvasNodeGenerationMode, submittedPrompt: string, intent: CanvasGenerationIntent = "new") => {
            if (isViewerRef.current) {
                message.warning(t("canvas.collabWatchMode.warnOwnerOnly"));
                return;
            }
            const sourceNode = nodesRef.current.find((node) => node.id === nodeId);
            const prompt = intent === "repeat" ? (submittedPrompt.trim() || sourceNode?.metadata?.prompt || "") : submittedPrompt;
            const generationConfig = buildGenerationConfig(effectiveConfig, sourceNode, mode);
            const videoTool = mode === "video" ? getVideoToolCategory(generationConfig, sourceNode) : undefined;
            if (!isAiConfigReady(generationConfig, generationConfig.model)) {
                openConfigDialog(true);
                return;
            }

            const previousSeed = sourceNode?.metadata?.seed ?? sourceNode?.metadata?.images?.[0]?.seed;
            const nextSeed = generateNextSeed(previousSeed, mode === "video" ? 1_000_000_000 : 9007199254740991);

            // useBuiltinPanel.writeBackToSelf reuses built-in generation while writing the result back to the plugin node.
            // Image mode currently supports display-only nodes such as panoramas, with a useBuiltinPanel.promptPrefix.
            const builtinPanel = sourceNode ? getNodeDefinition(sourceNode.type)?.useBuiltinPanel : undefined;
            if (sourceNode && builtinPanel?.writeBackToSelf && builtinPanel.mode === "image") {
                const scene = prompt.trim();
                if (!scene) return;
                const controller = startGenerationRequest(nodeId, nodeId, nodeId);
                setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, prompt: scene, composerContent: undefined, status: NODE_STATUS_LOADING, errorDetails: undefined, seed: nextSeed } } : node)));
                try {
                    const fullPrompt = (builtinPanel.promptPrefix || "") + scene;
                    const targetProfile = getModelProfile(generationConfig.model);
                    const context = await hydrateNodeGenerationContext(buildNodeGenerationContext(nodeId, nodesRef.current, connectionsRef.current, fullPrompt, targetProfile));
                    const refs = context.referenceImages;
                    const onProgress = (status: string, detail?: NodeGenerationProgressDetail) => {
                        setNodes((prev) => updateNodeGenerationProgress(prev, nodeId, status, detail));
                    };
                    const snapshot = await taskEngine.submitNodeTask({
                        nodeId,
                        config: generationConfig,
                        prompt: context.prompt,
                        mode: "image",
                        size: resolveImageGenerationSize(generationConfig.size || sourceNode?.metadata?.size, generationConfig.quality),
                        seed: nextSeed,
                        references: refs.map((ref) => ({
                            id: ref.id,
                            type: "image",
                            dataUrl: ref.dataUrl,
                            url: ref.url,
                            width: ref.width,
                            height: ref.height,
                        })),
                        options: {
                            signal: controller.signal,
                            onProgress: (snap) => {
                                onProgress(snap.phase, {
                                    progressPct: snap.progressPct,
                                    progressNodeClassType: snap.progressNode?.classType,
                                    progressNodeStep: snap.progressNode?.step,
                                    progressNodeSteps: snap.progressNode?.steps,
                                    queuePosition: snap.queuePosition,
                                    jobId: snap.jobId,
                                });
                            },
                        },
                        metadata: {
                            nodeTitle: sourceNode.title,
                            nodeType: sourceNode.type,
                            modelName: generationConfig.model,
                            promptDigest: scene.slice(0, 60),
                        },
                    });
                    const artifact = snapshot.artifacts?.find((a) => a.type === "image") || snapshot.artifacts?.[0];
                    if (!artifact || !("url" in artifact) || !artifact.url) {
                        throw new Error(snapshot.error || t("canvas.projectPage.generationFailed"));
                    }
                    const uploaded = await uploadImage(artifact.url);
                    setNodes((prev) =>
                        prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, ...imageMetadata(uploaded), prompt: scene, composerContent: undefined, model: generationConfig.model, status: NODE_STATUS_SUCCESS, errorDetails: undefined, seed: nextSeed } } : node)),
                    );
                    setDialogNodeId(null);
                } catch (error) {
                    if (!isGenerationCanceled(error)) {
                        const errorDetails = error instanceof Error ? error.message : t("canvas.projectPage.generationFailed");
                        message.error(errorDetails);
                        setNodes((prev) => failCanvasGeneration(prev, { nodeId, error }));
                    }
                } finally {
                    finishGenerationRequest(nodeId, controller);
                }
                return;
            }

            const isRepeat = intent === "repeat";
            const runController = isRepeat ? new AbortController() : startGenerationRequest(nodeId, nodeId, nodeId);
            let generationContext: NodeGenerationContext;
            try {
                if (videoTool && isRepeat) {
                    const saved = await restoreGenerationContext({ ...sourceNode?.metadata, effectivePrompt: prompt === sourceNode?.metadata?.prompt ? sourceNode?.metadata?.effectivePrompt : prompt });
                    if (!saved) throw new Error(t("canvas.projectPage.generationSnapshotMissing"));
                    generationContext = saved;
                } else {
                    const targetProfile = getModelProfile(generationConfig.model);
                    generationContext = await hydrateNodeGenerationContext(buildNodeGenerationContext(nodeId, nodesRef.current, connectionsRef.current, prompt, targetProfile));
                    // Metadata-only references have no canvas connection to replay. New connected images replace them.
                    const savedImages = videoTool && !generationContext.referenceImages.length
                        ? sourceNode?.metadata?.generationReferences?.filter((reference) => reference.kind === "image" && !nodesRef.current.some((node) => node.id === reference.nodeId))
                        : undefined;
                    if (savedImages?.length) {
                        const saved = await restoreGenerationContext({ effectivePrompt: generationContext.prompt, generationReferences: savedImages });
                        generationContext = { ...generationContext, referenceImages: saved!.referenceImages, imageCount: saved!.imageCount, generationReferences: [...generationContext.generationReferences, ...savedImages] };
                    }
                }
            } catch (error) {
                message.error(error instanceof Error ? error.message : t("canvas.projectPage.referenceMissing"));
                if (videoTool || shouldMarkGenerationSourceStatus(sourceNode)) setNodes((prev) => failCanvasGeneration(prev, { nodeId, error }));
                if (!isRepeat) finishGenerationRequest(nodeId, runController);
                return;
            }
            const effectivePrompt = generationContext.prompt.trim();
            if (runController.signal.aborted) {
                if (!isRepeat) finishGenerationRequest(nodeId, runController);
                return;
            }
            const markSourceStatus = shouldMarkGenerationSourceStatus(sourceNode);
            if (!effectivePrompt && (mode === "text" || mode === "audio")) {
                if (!isRepeat) finishGenerationRequest(nodeId, runController);
                return;
            }
            let pendingChildIds: string[] = [];
            if (markSourceStatus) setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, ...(node.type === CanvasNodeType.Config ? {} : { prompt }), status: NODE_STATUS_LOADING, errorDetails: undefined } } : node)));

            try {
                if (mode === "image") {
                    const count = getGenerationCount(generationConfig.count);
                    const isConfigNode = sourceNode?.type === CanvasNodeType.Config;
                    const isImageNode = sourceNode?.type === CanvasNodeType.Image;
                    const isEmptyImageNode = isImageNode && !sourceNode?.metadata?.content;
                    const referenceImages = generationContext.referenceImages;
                    const generationReferences = generationContext.generationReferences;
                    const generationType = referenceImages.length ? ("edit" as const) : ("generation" as const);
                    const generationMetadata = buildImageGenerationMetadata(generationType, generationConfig, count, referenceImages);
                    const parentConfig = NODE_DEFAULT_SIZE[isConfigNode ? CanvasNodeType.Config : isImageNode ? CanvasNodeType.Image : CanvasNodeType.Text];
                    const imageConfig = NODE_DEFAULT_SIZE[CanvasNodeType.Image];
                    const parentPosition = sourceNode?.position || { x: 0, y: 0 };
                    const rootId = isEmptyImageNode ? nodeId : nanoid();
                    const imageIds = Array.from({ length: count }, () => nanoid());
                    pendingChildIds = [rootId];
                    const targetNode = isEmptyImageNode ? sourceNode : undefined;
                    const targetSize = generationConfig.size || sourceNode?.metadata?.size;
                    const firstRef = referenceImages[0];
                    const refNode = firstRef ? nodesRef.current.find((n) => n.id === firstRef.id) : undefined;
                    const referenceWidth = firstRef?.width || refNode?.metadata?.naturalWidth || refNode?.width;
                    const referenceHeight = firstRef?.height || refNode?.metadata?.naturalHeight || refNode?.height;
                    const rootDimensions = resolveSkeletonDimensions({
                        targetSize,
                        referenceWidth,
                        referenceHeight,
                        userWidth: targetNode?.width,
                        userHeight: targetNode?.height,
                        freeResize: targetNode?.metadata?.freeResize,
                        baseMaxBound: imageConfig.width,
                    });
                    const rootPosition = isEmptyImageNode && sourceNode
                        ? {
                              x: sourceNode.position.x + sourceNode.width / 2 - rootDimensions.width / 2,
                              y: sourceNode.position.y + sourceNode.height / 2 - rootDimensions.height / 2,
                          }
                        : calculateBranchNodePosition(sourceNode, rootDimensions, nodesRef.current);
                    const rootNode: CanvasNodeData = {
                        id: rootId,
                        type: CanvasNodeType.Image,
                        title: isEmptyImageNode && sourceNode?.title ? sourceNode.title : generateNextNodeTitle(CanvasNodeType.Image, nodesRef.current),
                        position: rootPosition,
                        width: rootDimensions.width,
                        height: rootDimensions.height,
                        metadata: {
                            ...(isRepeat && sourceNode?.metadata ? cloneNodeMetadata(sourceNode.metadata, sourceNode.type) : {}),
                            prompt,
                            effectivePrompt,
                            size: targetSize,
                            composerContent: undefined,
                            channelId: sourceNode?.metadata?.channelId,
                            workflowId: sourceNode?.metadata?.workflowId,
                            status: NODE_STATUS_LOADING,
                            jobId: undefined,
                            isTimeout: undefined,
                            errorDetails: undefined,
                            seed: nextSeed,
                            images: imageIds.map((id, index) => ({ id, status: NODE_STATUS_LOADING, content: "", storageKey: "", naturalWidth: 0, naturalHeight: 0, bytes: 0, mimeType: "", seed: (nextSeed + index) % 9007199254740991 })),
                            primaryImageId: undefined,
                            content: undefined,
                            storageKey: undefined,
                            naturalWidth: undefined,
                            naturalHeight: undefined,
                            bytes: undefined,
                            mimeType: undefined,
                            ...generationMetadata,
                            generationMode: mode,
                            generationReferences,
                            generationOriginNodeId: sourceNode?.metadata?.generationOriginNodeId || nodeId,
                        },
                    };

                    setNodes((prev) => [
                        ...prev.map((node) =>
                            node.id === nodeId
                                ? isConfigNode
                                    ? {
                                          ...node,
                                          metadata: { ...node.metadata, status: NODE_STATUS_LOADING, errorDetails: undefined },
                                      }
                                    : isEmptyImageNode
                                      ? {
                                            ...node,
                                            position: rootNode.position,
                                            width: rootNode.width,
                                            height: rootNode.height,
                                            metadata: { ...node.metadata, ...rootNode.metadata, prompt, effectivePrompt, composerContent: undefined, errorDetails: undefined },
                                        }
                                      : isImageNode
                                        ? {
                                              ...node,
                                              metadata: { ...node.metadata, status: NODE_STATUS_SUCCESS, errorDetails: undefined },
                                          }
                                        : {
                                              ...node,
                                              type: CanvasNodeType.Text,
                                              width: parentConfig.width,
                                              height: parentConfig.height,
                                              metadata: { ...node.metadata, content: prompt, prompt, composerContent: undefined, status: NODE_STATUS_SUCCESS, fontSize: 14, errorDetails: undefined },
                                          }
                                : node,
                        ),
                        ...(isEmptyImageNode ? [] : [rootNode]),
                    ]);
                    if (!isEmptyImageNode) {
                        const nextConnections = buildGeneratedNodeConnections(nodeId, rootId, intent, connectionsRef.current, nodesRef.current);
                        connectionsRef.current = [...connectionsRef.current, ...nextConnections];
                        setConnections((prev) => [...prev, ...nextConnections]);
                    }
                    setSelectedNodeIds(new Set([rootId]));
                    setSelectedConnectionId(null);
                    setDialogNodeId(rootId);

                    const controller = isRepeat
                        ? startGenerationRequest(rootId, nodeId, rootId, runController)
                        : rootId === nodeId
                          ? runController
                          : startGenerationRequest(rootId, nodeId, nodeId, runController);
                    let hasSuccess = false;
                    let hasFailure = false;
                    let firstError = "";
                    await Promise.all(
                        imageIds.map(async (imageId, index) => {
                            const slotSeed = (nextSeed + index) % 9007199254740991;
                            try {
                                const handleBatchProgress = (status: string, detail?: NodeGenerationProgressDetail) => {
                                    setNodes((prev) => updateNodeGenerationProgress(prev, rootId, status, detail, imageId));
                                };
                                const snapshot = await taskEngine.submitNodeTask({
                                    nodeId: rootId,
                                    config: generationConfig,
                                    prompt: effectivePrompt,
                                    mode: "image",
                                    size: resolveImageGenerationSize(targetSize, generationConfig.quality),
                                    seed: slotSeed,
                                    references: referenceImages.map((ref) => ({
                                        id: ref.id,
                                        type: "image",
                                        dataUrl: ref.dataUrl,
                                        url: ref.url,
                                        width: ref.width,
                                        height: ref.height,
                                    })),
                                    options: {
                                        signal: controller.signal,
                                        onProgress: (snap) => {
                                            handleBatchProgress(snap.phase, {
                                                progressPct: snap.progressPct,
                                                progressNodeClassType: snap.progressNode?.classType,
                                                progressNodeStep: snap.progressNode?.step,
                                                progressNodeSteps: snap.progressNode?.steps,
                                                queuePosition: snap.queuePosition,
                                                jobId: snap.jobId,
                                            });
                                        },
                                    },
                                    metadata: {
                                        nodeTitle: rootNode.title,
                                        nodeType: mode,
                                        modelName: generationConfig.model,
                                        promptDigest: effectivePrompt.slice(0, 60),
                                    },
                                });

                                const artifact = snapshot.artifacts?.find((a) => a.type === "image") || snapshot.artifacts?.[0];
                                if (!artifact || !("url" in artifact) || !artifact.url) {
                                    throw new Error(snapshot.error || t("canvas.projectPage.generationFailed"));
                                }
                                const uploaded = artifact.storageKey
                                    ? {
                                          url: artifact.url,
                                          storageKey: artifact.storageKey,
                                          width: artifact.width || 0,
                                          height: artifact.height || 0,
                                          bytes: 0,
                                          mimeType: "image/png",
                                      }
                                    : await uploadImage(artifact.url);
                                const item: CanvasNodeImage = {
                                    id: imageId,
                                    status: NODE_STATUS_SUCCESS,
                                    content: uploaded.url,
                                    storageKey: uploaded.storageKey,
                                    naturalWidth: uploaded.width,
                                    naturalHeight: uploaded.height,
                                    bytes: uploaded.bytes,
                                    mimeType: uploaded.mimeType,
                                    seed: slotSeed,
                                };
                                setNodes((prev) =>
                                    prev.map((node) => {
                                        if (node.id !== rootId) return node;
                                        const images = node.metadata?.images?.map((image) => (image.id === imageId ? item : image)) || [];
                                        const hasActivePrimary = Boolean(node.metadata?.primaryImageId && images.some((image) => image.id === node.metadata?.primaryImageId && Boolean(image.content)));
                                        if (hasActivePrimary) return { ...node, metadata: { ...node.metadata, images } };
                                        const shouldLockFrame = Boolean(
                                            node.metadata?.freeResize ||
                                            isAspectRatioClose(node.width, node.height, uploaded.width, uploaded.height)
                                        );
                                        const maxEdge = Math.max(node.width, node.height, CANVAS_NODE_MAX_BOUND);
                                        const imageSize = shouldLockFrame
                                            ? { width: node.width, height: node.height }
                                             : fitNodeSize(uploaded.width, uploaded.height, maxEdge, maxEdge);
                                        const center = { x: node.position.x + node.width / 2, y: node.position.y + node.height / 2 };
                                        const position = shouldLockFrame
                                            ? node.position
                                            : { x: center.x - imageSize.width / 2, y: center.y - imageSize.height / 2 };
                                        return {
                                            ...node,
                                            position,
                                            ...imageSize,
                                            metadata: {
                                                ...node.metadata,
                                                content: item.content,
                                                storageKey: item.storageKey,
                                                naturalWidth: item.naturalWidth,
                                                naturalHeight: item.naturalHeight,
                                                bytes: item.bytes,
                                                mimeType: item.mimeType,
                                                images,
                                                primaryImageId: imageId,
                                                seed: slotSeed,
                                            },
                                        };
                                    }),
                                );
                                hasSuccess = true;
                                if (isConfigNode) setNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, seed: slotSeed } } : node)));
                                return true;
                            } catch (error) {
                                if (isGenerationCanceled(error)) return false;
                                const errorDetails = error instanceof Error ? error.message : t("canvas.projectPage.generationFailed");
                                if (!firstError) firstError = errorDetails;
                                hasFailure = true;
                                setNodes((prev) => failCanvasGeneration(prev, { nodeId: rootId, sourceNodeId: nodeId, slotId: imageId, error, intent }));
                            }
                            return false;
                        }),
                    );
                    if (rootId !== nodeId) finishGenerationRequest(rootId, controller);
                    if (controller.signal.aborted) {
                        setNodes((prev) =>
                            prev.map((node) => {
                                if (node.id !== rootId && node.id !== nodeId) return node;
                                const completedImages = node.metadata?.images?.filter((img) => Boolean(img.content)) || [];
                                const hasCompleted = completedImages.length > 0 || Boolean(node.metadata?.content);
                                const primaryImage = completedImages.find((img) => img.id === node.metadata?.primaryImageId) || completedImages[0];
                                return {
                                    ...node,
                                    metadata: {
                                        ...node.metadata,
                                        status: hasCompleted ? NODE_STATUS_SUCCESS : NODE_STATUS_IDLE,
                                        errorDetails: undefined,
                                        jobId: undefined,
                                        isTimeout: undefined,
                                        ...(hasCompleted && primaryImage && !node.metadata?.content
                                            ? {
                                                  content: primaryImage.content,
                                                  storageKey: primaryImage.storageKey,
                                                  primaryImageId: primaryImage.id,
                                                  naturalWidth: primaryImage.naturalWidth,
                                                  naturalHeight: primaryImage.naturalHeight,
                                                  bytes: primaryImage.bytes,
                                                  mimeType: primaryImage.mimeType,
                                              }
                                            : {}),
                                        images: completedImages.length > 0
                                            ? node.metadata?.images?.map((image) =>
                                                  image.status === NODE_STATUS_LOADING
                                                      ? { ...image, status: NODE_STATUS_IDLE, errorDetails: undefined, jobId: undefined, isTimeout: undefined }
                                                      : image,
                                              )
                                            : undefined,
                                    },
                                };
                            }),
                        );
                        return;
                    }
                    if (hasFailure) {
                        message.error(hasSuccess ? t("canvas.projectPage.partialFailed") : firstError || t("canvas.projectPage.generationFailed"));
                    }
                    setNodes((prev) => settleCanvasGeneration(prev, { nodeId: rootId, sourceNodeId: nodeId }));
                    return;
                }

                if (mode === "video") {
                    const isEmptyVideoNode = sourceNode?.type === CanvasNodeType.Video && !sourceNode.metadata?.content;
                    const videoId = isEmptyVideoNode ? nodeId : nanoid();
                    const parent = sourceNode?.position || { x: 0, y: 0 };
                    const targetVideoNode = isEmptyVideoNode ? sourceNode : undefined;
                    const videoConfig = NODE_DEFAULT_SIZE[CanvasNodeType.Video];
                    const firstRef = generationContext.referenceImages[0];
                    const refNode = firstRef ? nodesRef.current.find((n) => n.id === firstRef.id) : undefined;
                    const referenceWidth = firstRef?.width || refNode?.metadata?.naturalWidth || refNode?.width;
                    const referenceHeight = firstRef?.height || refNode?.metadata?.naturalHeight || refNode?.height;
                    const videoTargetSize = generationConfig.size || sourceNode?.metadata?.size;
                    const videoDimensions = resolveSkeletonDimensions({
                        targetSize: videoTargetSize,
                        referenceWidth,
                        referenceHeight,
                        userWidth: targetVideoNode?.width,
                        userHeight: targetVideoNode?.height,
                        freeResize: targetVideoNode?.metadata?.freeResize,
                        baseMaxBound: videoConfig.width,
                        defaultRatio: "16:9",
                    });
                    const videoPosition = isEmptyVideoNode && sourceNode
                        ? {
                              x: sourceNode.position.x + sourceNode.width / 2 - videoDimensions.width / 2,
                              y: sourceNode.position.y + sourceNode.height / 2 - videoDimensions.height / 2,
                          }
                        : calculateBranchNodePosition(sourceNode, videoDimensions, nodesRef.current);
                    const videoNode: CanvasNodeData = {
                        id: videoId,
                        type: CanvasNodeType.Video,
                        title: isEmptyVideoNode && sourceNode?.title ? sourceNode.title : generateNextNodeTitle(CanvasNodeType.Video, nodesRef.current),
                        position: videoPosition,
                        width: videoDimensions.width,
                        height: videoDimensions.height,
                        metadata: {
                            ...(isRepeat && sourceNode?.metadata ? cloneNodeMetadata(sourceNode.metadata, sourceNode.type) : {}),
                            prompt,
                            effectivePrompt,
                            composerContent: undefined,
                            channelId: sourceNode?.metadata?.channelId,
                            workflowId: sourceNode?.metadata?.workflowId,
                            status: NODE_STATUS_LOADING,
                            model: videoTool ? undefined : generationConfig.model,
                            modelId: videoTool ? undefined : sourceNode?.metadata?.modelId,
                            supportedTools: videoTool ? sourceNode?.metadata?.supportedTools : undefined,
                            size: videoTargetSize,
                            seconds: generationConfig.videoSeconds,
                            videoMode: generationConfig.videoMode,
                            vquality: generationConfig.vquality,
                            generateAudio: generationConfig.videoGenerateAudio,
                            watermark: generationConfig.videoWatermark,
                            references: generationReferenceUrls(generationContext),
                            generationMode: mode,
                            generationReferences: generationContext.generationReferences,
                            generationOriginNodeId: sourceNode?.metadata?.generationOriginNodeId || nodeId,
                            seed: nextSeed,
                            images: undefined,
                            primaryImageId: undefined,
                            texts: undefined,
                            primaryTextId: undefined,
                            content: undefined,
                            storageKey: undefined,
                            jobId: undefined,
                            isTimeout: undefined,
                            errorDetails: undefined,
                        },
                    };
                    pendingChildIds = [videoId];
                    setNodes((prev) =>
                        isEmptyVideoNode
                            ? prev.map((node) => (node.id === nodeId ? { ...node, ...videoNode, title: node.title, metadata: { ...node.metadata, ...videoNode.metadata, prompt, effectivePrompt, composerContent: undefined } } : node))
                            : [...prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, status: node.type === CanvasNodeType.Config ? NODE_STATUS_LOADING : NODE_STATUS_SUCCESS, errorDetails: undefined } } : node)), videoNode],
                    );
                    if (!isEmptyVideoNode) {
                        const nextConnections = buildGeneratedNodeConnections(nodeId, videoId, intent, connectionsRef.current, nodesRef.current);
                        connectionsRef.current = [...connectionsRef.current, ...nextConnections];
                        setConnections((prev) => [...prev, ...nextConnections]);
                    }
                    setSelectedNodeIds(new Set([videoId]));
                    setSelectedConnectionId(null);
                    setDialogNodeId(videoId);
                    const controller = isRepeat
                        ? startGenerationRequest(videoId, nodeId, videoId, runController)
                        : isEmptyVideoNode
                          ? runController
                          : startGenerationRequest(videoId, nodeId, nodeId, runController);
                    let currentJobId = "";
                    try {
                        if (videoTool) validateVideoToolInputs(videoTool, generationContext);
                        const video = await storeGeneratedVideo(
                            await requestVideoGeneration(generationConfig, effectivePrompt, generationContext.referenceImages, {
                                signal: controller.signal,
                                channelId: generationConfig.channelId,
                                workflowId: generationConfig.workflowId,
                                videoMode: generationConfig.videoMode === "frame" ? "frame" : "omni",
                                model: videoTool ? undefined : sourceNode?.metadata?.modelId,
                                firstFrame: videoTool ? undefined : generationContext.referenceImages[0],
                                lastFrame: videoTool ? undefined : generationContext.referenceImages[1],
                                referenceVideos: generationContext.referenceVideos,
                                referenceAudios: generationContext.referenceAudios,
                                seed: nextSeed,
                                onProgress: (status, detail) => {
                                    setNodes((prev) => updateNodeGenerationProgress(prev, videoId, status, detail));
                                    syncNodeTaskProgress(
                                        videoId,
                                        "video",
                                        videoNode.title,
                                        generationConfig.model,
                                        effectivePrompt.slice(0, 60),
                                        () => currentJobId,
                                        (id) => { currentJobId = id; },
                                        status,
                                        detail,
                                    );
                                },
                            }),
                        );
                        syncNodeTaskSuccess(videoId, currentJobId, {
                            type: "video",
                            url: video.url,
                            storageKey: video.storageKey,
                        });
                        setNodes((prev) =>
                            prev.map((node) => {
                                if (node.id !== videoId) return node;
                                const shouldLockVideoFrame = Boolean(
                                    node.metadata?.freeResize ||
                                    isAspectRatioClose(node.width, node.height, video.width || node.width, video.height || node.height)
                                );
                                const edge = Math.max(node.width, node.height, CANVAS_NODE_MAX_BOUND);
                                const videoSize = shouldLockVideoFrame
                                    ? { width: node.width, height: node.height }
                                    : fitNodeSize(video.width || node.width, video.height || node.height, edge, edge);
                                return {
                                    ...node,
                                    width: videoSize.width,
                                    height: videoSize.height,
                                    position: shouldLockVideoFrame
                                        ? node.position
                                        : { x: node.position.x + node.width / 2 - videoSize.width / 2, y: node.position.y + node.height / 2 - videoSize.height / 2 },
                                    metadata: {
                                        ...node.metadata,
                                        ...videoMetadata(video),
                                        prompt,
                                        effectivePrompt,
                                        composerContent: undefined,
                                        model: videoTool ? undefined : generationConfig.model,
                                        modelId: videoTool ? undefined : sourceNode?.metadata?.modelId || generationConfig.model,
                                        supportedTools: videoTool ? sourceNode?.metadata?.supportedTools : getModelProfile(sourceNode?.metadata?.modelId || generationConfig.model)?.supportedTools,
                                        size: generationConfig.size,
                                        seconds: generationConfig.videoSeconds,
                                        videoMode: generationConfig.videoMode,
                                        vquality: generationConfig.vquality,
                                        generateAudio: generationConfig.videoGenerateAudio,
                                        watermark: generationConfig.videoWatermark,
                                        references: generationReferenceUrls(generationContext),
                                        seed: nextSeed,
                                    },
                                };
                            }),
                        );
                        setNodes((prev) => settleCanvasGeneration(prev, { nodeId: videoId, sourceNodeId: nodeId }));
                    } catch (error) {
                        syncNodeTaskError(videoId, currentJobId, error);
                        throw error;
                    } finally {
                        finishGenerationRequest(videoId, controller);
                    }
                    return;
                }

                if (mode === "audio") {
                    const spec = NODE_DEFAULT_SIZE[CanvasNodeType.Audio];
                    const isEmptyAudioNode = sourceNode?.type === CanvasNodeType.Audio && !sourceNode.metadata?.content;
                    const audioId = isEmptyAudioNode ? nodeId : nanoid();
                    const parent = sourceNode?.position || { x: 0, y: 0 };
                    const audioNode: CanvasNodeData = {
                        id: audioId,
                        type: CanvasNodeType.Audio,
                        title: isEmptyAudioNode && sourceNode?.title ? sourceNode.title : generateNextNodeTitle(CanvasNodeType.Audio, nodesRef.current),
                        position: isEmptyAudioNode && sourceNode ? sourceNode.position : calculateBranchNodePosition(sourceNode, spec, nodesRef.current),
                        width: isEmptyAudioNode && sourceNode ? sourceNode.width : spec.width,
                        height: isEmptyAudioNode && sourceNode ? sourceNode.height : spec.height,
                        metadata: {
                            ...(isRepeat && sourceNode?.metadata ? cloneNodeMetadata(sourceNode.metadata, sourceNode.type) : {}),
                            prompt,
                            effectivePrompt,
                            composerContent: undefined,
                            channelId: sourceNode?.metadata?.channelId,
                            workflowId: sourceNode?.metadata?.workflowId,
                            status: NODE_STATUS_LOADING,
                            generationMode: mode,
                            generationReferences: generationContext.generationReferences,
                            generationOriginNodeId: sourceNode?.metadata?.generationOriginNodeId || nodeId,
                            ...buildAudioGenerationMetadata(generationConfig),
                            images: undefined,
                            primaryImageId: undefined,
                            texts: undefined,
                            primaryTextId: undefined,
                            content: undefined,
                            storageKey: undefined,
                            jobId: undefined,
                            isTimeout: undefined,
                            errorDetails: undefined,
                        },
                    };
                    pendingChildIds = [audioId];
                    setNodes((prev) =>
                        isEmptyAudioNode
                            ? prev.map((node) => (node.id === nodeId ? { ...node, ...audioNode, title: node.title, metadata: { ...node.metadata, ...audioNode.metadata, prompt, effectivePrompt, composerContent: undefined } } : node))
                            : [...prev.map((node) => (node.id === nodeId ? { ...node, metadata: { ...node.metadata, status: node.type === CanvasNodeType.Config ? NODE_STATUS_LOADING : NODE_STATUS_SUCCESS, errorDetails: undefined } } : node)), audioNode],
                    );
                    if (!isEmptyAudioNode) {
                        const nextConnections = buildGeneratedNodeConnections(nodeId, audioId, intent, connectionsRef.current, nodesRef.current);
                        connectionsRef.current = [...connectionsRef.current, ...nextConnections];
                        setConnections((prev) => [...prev, ...nextConnections]);
                    }
                    setSelectedNodeIds(new Set([audioId]));
                    setSelectedConnectionId(null);
                    setDialogNodeId(audioId);
                    const controller = isRepeat
                        ? startGenerationRequest(audioId, nodeId, audioId, runController)
                        : isEmptyAudioNode
                          ? runController
                          : startGenerationRequest(audioId, nodeId, nodeId, runController);
                    let currentJobId = "";
                    try {
                        const duration = Number(sourceNode?.metadata?.seconds || generationConfig.audioSeconds) || 60;
                        const initialSeed = sourceNode?.metadata?.seed;
                        const modelId = sourceNode?.metadata?.modelId || "audio-minimax-music-3";
                        const result = await requestAudioGeneration(generationConfig, effectivePrompt, {
                            signal: controller.signal,
                            onProgress: (status, detail) => {
                                setNodes((prev) => updateNodeGenerationProgress(prev, audioId, status, detail));
                                syncNodeTaskProgress(
                                    audioId,
                                    "audio",
                                    audioNode.title,
                                    modelId,
                                    effectivePrompt.slice(0, 60),
                                    () => currentJobId,
                                    (id) => { currentJobId = id; },
                                    status,
                                    detail,
                                );
                            },
                            duration,
                            seed: initialSeed,
                            model: modelId,
                            channelId: sourceNode?.metadata?.channelId,
                            workflowId: sourceNode?.metadata?.workflowId,
                        });
                        const audio = await storeGeneratedAudio(result.blob);
                        syncNodeTaskSuccess(audioId, currentJobId || result.jobId, {
                            type: "audio",
                            url: audio.url,
                            storageKey: audio.storageKey,
                        });
                        setNodes((prev) =>
                            prev.map((node) =>
                                node.id === audioId
                                    ? {
                                          ...node,
                                          metadata: {
                                              ...node.metadata,
                                              ...audioMetadata(audio),
                                              prompt,
                                              effectivePrompt,
                                              composerContent: undefined,
                                              modelId,
                                              channelId: sourceNode?.metadata?.channelId,
                                              workflowId: sourceNode?.metadata?.workflowId,
                                              seconds: String(duration),
                                              seed: result.seed,
                                              jobId: result.jobId,
                                              status: NODE_STATUS_SUCCESS,
                                          },
                                      }
                                    : node,
                            ),
                        );
                        setNodes((prev) => settleCanvasGeneration(prev, { nodeId: audioId, sourceNodeId: nodeId }));
                    } catch (error) {
                        syncNodeTaskError(audioId, currentJobId, error);
                        throw error;
                    } finally {
                        finishGenerationRequest(audioId, controller);
                    }
                    return;
                }

                const isConfigNode = sourceNode?.type === CanvasNodeType.Config;
                const textCount = getGenerationCount(String(sourceNode?.metadata?.textCount || 1));
                const parentConfig = NODE_DEFAULT_SIZE[isConfigNode ? CanvasNodeType.Config : CanvasNodeType.Text];
                const textConfig = NODE_DEFAULT_SIZE[CanvasNodeType.Text];
                const parentPosition = sourceNode?.position || { x: 0, y: 0 };
                const sourceTextContent = sourceNode?.type === CanvasNodeType.Text ? sourceNode.metadata?.content?.trim() || "" : "";
                const isEmptyTextNode = sourceNode?.type === CanvasNodeType.Text && !sourceTextContent && intent !== "repeat";
                const rootId = isEmptyTextNode ? nodeId : nanoid();
                const textIds = Array.from({ length: textCount }, () => nanoid());
                const rootNode: CanvasNodeData = {
                    id: rootId,
                    type: CanvasNodeType.Text,
                    title: isEmptyTextNode && sourceNode?.title ? sourceNode.title : generateNextNodeTitle(CanvasNodeType.Text, nodesRef.current),
                    position: isEmptyTextNode && sourceNode ? sourceNode.position : calculateBranchNodePosition(sourceNode, textConfig, nodesRef.current),
                    width: isEmptyTextNode && sourceNode ? sourceNode.width : textConfig.width,
                    height: isEmptyTextNode && sourceNode ? sourceNode.height : textConfig.height,
                    metadata: {
                        ...(isRepeat && sourceNode?.metadata ? cloneNodeMetadata(sourceNode.metadata, sourceNode.type) : {}),
                        prompt,
                        effectivePrompt,
                        composerContent: undefined,
                        channelId: sourceNode?.metadata?.channelId,
                        workflowId: sourceNode?.metadata?.workflowId,
                        status: NODE_STATUS_LOADING,
                        fontSize: sourceNode?.metadata?.fontSize || 14,
                        model: generationConfig.model,
                        modelId: sourceNode?.metadata?.modelId || "text-qwen-35",
                        maxLength: sourceNode?.metadata?.maxLength,
                        thinking: sourceNode?.metadata?.thinking,
                        reasoningEffort: generationConfig.reasoningEffort,
                        generationMode: mode,
                        generationReferences: generationContext.generationReferences,
                        generationOriginNodeId: sourceNode?.metadata?.generationOriginNodeId || nodeId,
                        textCount,
                        seed: nextSeed,
                        images: undefined,
                        primaryImageId: undefined,
                        storageKey: undefined,
                        naturalWidth: undefined,
                        naturalHeight: undefined,
                        bytes: undefined,
                        mimeType: undefined,
                        content: "",
                        texts: textIds.map((id, index) => ({ id, status: NODE_STATUS_LOADING, content: "", seed: (nextSeed + index) % 9007199254740991 })),
                        primaryTextId: textIds[0],
                        jobId: undefined,
                        isTimeout: undefined,
                        errorDetails: undefined,
                    },
                };
                pendingChildIds = [rootId];
                setNodes((prev) =>
                    isEmptyTextNode
                        ? prev.map((node) => (node.id === nodeId ? { ...node, ...rootNode, title: node.title, metadata: { ...node.metadata, ...rootNode.metadata, prompt, effectivePrompt, composerContent: undefined } } : node))
                        : [
                              ...prev.map((node) =>
                                  node.id === nodeId
                                      ? isConfigNode
                                          ? { ...node, metadata: { ...node.metadata, status: NODE_STATUS_LOADING, errorDetails: undefined } }
                                          : { ...node, metadata: { ...node.metadata, status: NODE_STATUS_SUCCESS, errorDetails: undefined } }
                                      : node,
                              ),
                              rootNode,
                          ],
                );
                if (!isEmptyTextNode) {
                    const nextConnections = buildGeneratedNodeConnections(nodeId, rootId, intent, connectionsRef.current, nodesRef.current);
                    connectionsRef.current = [...connectionsRef.current, ...nextConnections];
                    setConnections((prev) => [...prev, ...nextConnections]);
                }
                setSelectedNodeIds(new Set([rootId]));
                setSelectedConnectionId(null);
                setDialogNodeId(rootId);

                const controller = isRepeat
                    ? startGenerationRequest(rootId, nodeId, rootId, runController)
                    : rootId === nodeId
                      ? runController
                      : startGenerationRequest(rootId, nodeId, nodeId, runController);
                const results = await Promise.all(
                    textIds.map(async (textId, index): Promise<CanvasNodeText | null> => {
                        let streamed = "";
                        let currentJobId = "";
                        const slotSeed = (nextSeed + index) % 9007199254740991;
                        try {
                            const answer = await requestImageQuestion(
                                generationConfig,
                                buildNodeResponseMessages({ ...generationContext, prompt: effectivePrompt }),
                                (text) => {
                                    streamed = text;
                                    setNodes((prev) =>
                                        prev.map((node) =>
                                            node.id === rootId
                                                ? {
                                                      ...node,
                                                      metadata: {
                                                          ...node.metadata,
                                                          ...(node.metadata?.primaryTextId === textId ? { content: text } : {}),
                                                          texts: node.metadata?.texts?.map((item) => (item.id === textId ? { ...item, content: text } : item)),
                                                      },
                                                  }
                                                : node,
                                        ),
                                    );
                                },
                                {
                                    signal: controller.signal,
                                    seed: slotSeed,
                                    maxLength: sourceNode?.metadata?.maxLength,
                                    thinking: sourceNode?.metadata?.thinking,
                                    onProgress: (status, detail) => {
                                        setNodes((prev) => {
                                            const next = updateNodeGenerationProgress(prev, rootId, status, detail, textId);
                                            if (status !== "submitted" || !detail?.jobId) return next;
                                            return next.map((n) =>
                                                n.id === rootId
                                                    ? {
                                                          ...n,
                                                          metadata: {
                                                              ...n.metadata,
                                                              ...(textCount === 1 ? { jobId: detail.jobId, isTimeout: undefined } : {}),
                                                              texts: n.metadata?.texts?.map((item) => (item.id === textId ? { ...item, jobId: detail.jobId, isTimeout: undefined } : item)),
                                                          },
                                                      }
                                                    : n,
                                            );
                                        });
                                        syncNodeTaskProgress(
                                            rootId,
                                            "text",
                                            rootNode.title,
                                            generationConfig.textModel || generationConfig.model,
                                            effectivePrompt.slice(0, 60),
                                            () => currentJobId,
                                            (id) => { currentJobId = id; },
                                            status,
                                            detail,
                                        );
                                    },
                                },
                            );
                            const content = answer || streamed;
                            syncNodeTaskSuccess(rootId, currentJobId, {
                                type: "text",
                                text: content,
                            });
                            setNodes((prev) =>
                                prev.map((node) =>
                                    node.id === rootId
                                        ? {
                                              ...node,
                                              metadata: {
                                                  ...node.metadata,
                                                  ...(node.metadata?.primaryTextId === textId ? { content } : {}),
                                                  texts: node.metadata?.texts?.map((item) => (item.id === textId ? { ...item, content, status: NODE_STATUS_SUCCESS, jobId: undefined, isTimeout: undefined, seed: slotSeed } : item)),
                                                  seed: nextSeed,
                                                  prompt,
                                                  effectivePrompt,
                                                  composerContent: undefined,
                                              },
                                          }
                                        : node,
                                ),
                            );
                            return { id: textId, status: NODE_STATUS_SUCCESS, content } satisfies CanvasNodeText;
                        } catch (error) {
                            syncNodeTaskError(rootId, currentJobId, error);
                            if (isGenerationCanceled(error)) return null;
                            const errorDetails = error instanceof Error ? error.message : t("canvas.projectPage.generationFailed");
                            setNodes((prev) => failCanvasGeneration(prev, { nodeId: rootId, sourceNodeId: nodeId, slotId: textId, error, intent }));
                            return { id: textId, status: NODE_STATUS_ERROR, content: streamed, errorDetails } satisfies CanvasNodeText;
                        }
                    }),
                );
                if (rootId !== nodeId) finishGenerationRequest(rootId, controller);
                if (controller.signal.aborted) {
                    setNodes((prev) =>
                        prev.map((node) => {
                            if (node.id !== rootId && node.id !== nodeId) return node;
                            const completedTexts = node.metadata?.texts?.filter((txt) => Boolean(txt.content)) || [];
                            const hasCompleted = completedTexts.length > 0 || Boolean(node.metadata?.content);
                            const primaryText = completedTexts.find((txt) => txt.id === node.metadata?.primaryTextId) || completedTexts[0];
                            return {
                                ...node,
                                metadata: {
                                    ...node.metadata,
                                    status: hasCompleted ? NODE_STATUS_SUCCESS : NODE_STATUS_IDLE,
                                    errorDetails: undefined,
                                    jobId: undefined,
                                    isTimeout: undefined,
                                    ...(hasCompleted && primaryText && !node.metadata?.content
                                        ? {
                                              content: primaryText.content,
                                              primaryTextId: primaryText.id,
                                          }
                                        : {}),
                                    texts: completedTexts.length > 0
                                        ? node.metadata?.texts?.map((text) =>
                                              text.status === NODE_STATUS_LOADING
                                                  ? { ...text, status: NODE_STATUS_IDLE, errorDetails: undefined, jobId: undefined, isTimeout: undefined }
                                                  : text,
                                          )
                                        : undefined,
                                },
                            };
                        }),
                    );
                    return;
                }
                const completedTexts = results.flatMap((item) => (item?.status === NODE_STATUS_SUCCESS ? [item] : []));
                const failedTexts = results.flatMap((item) => (item?.status === NODE_STATUS_ERROR ? [item] : []));
                const firstText = completedTexts[0];
                if (completedTexts.length <= 1) setExpandedBatchNodeIds((current) => new Set([...current].filter((id) => id !== rootId)));
                if (failedTexts.length) message.error(firstText ? t("canvas.projectPage.partialTextFailed") : failedTexts[0]?.errorDetails || t("canvas.projectPage.generationFailed"));
                setNodes((prev) => settleCanvasGeneration(prev, { nodeId: rootId, sourceNodeId: nodeId }));
            } catch (error) {
                if (isGenerationCanceled(error)) {
                    setNodes((prev) =>
                        prev.map((node) => {
                            if (node.id !== nodeId && !pendingChildIds.includes(node.id)) return node;
                            const completedImages = node.metadata?.images?.filter((img) => Boolean(img.content)) || [];
                            const completedTexts = node.metadata?.texts?.filter((txt) => Boolean(txt.content)) || [];
                            const hasCompleted = completedImages.length > 0 || completedTexts.length > 0 || Boolean(node.metadata?.content);
                            return {
                                ...node,
                                metadata: {
                                    ...node.metadata,
                                    status: hasCompleted ? NODE_STATUS_SUCCESS : NODE_STATUS_IDLE,
                                    errorDetails: undefined,
                                    jobId: undefined,
                                    isTimeout: undefined,
                                    images: completedImages.length > 0
                                        ? node.metadata?.images?.map((img) => (img.status === NODE_STATUS_LOADING ? { ...img, status: NODE_STATUS_IDLE, jobId: undefined, isTimeout: undefined } : img))
                                        : undefined,
                                    texts: completedTexts.length > 0
                                        ? node.metadata?.texts?.map((txt) => (txt.status === NODE_STATUS_LOADING ? { ...txt, status: NODE_STATUS_IDLE, jobId: undefined, isTimeout: undefined } : txt))
                                        : undefined,
                                },
                            };
                        }),
                    );
                    return;
                }
                const errorDetails = error instanceof Error ? error.message : t("canvas.projectPage.generationFailed");
                message.error(errorDetails);
                setNodes((prev) => {
                    const targets = pendingChildIds.length ? pendingChildIds : markSourceStatus ? [nodeId] : [];
                    return targets.reduce((nodes, outputId) => failCanvasGeneration(nodes, { nodeId: outputId, sourceNodeId: nodeId, error, intent }), prev);
                });
            } finally {
                pendingChildIds.forEach((childId) => {
                    if (childId !== nodeId) {
                        const childRequest = generationRequestsRef.current.get(childId);
                        if (childRequest) finishGenerationRequest(childId, childRequest.controller);
                    }
                });
                if (!isRepeat) finishGenerationRequest(nodeId, runController);
            }
        },
        [effectiveConfig, finishGenerationRequest, isAiConfigReady, message, openConfigDialog, startGenerationRequest, t],
    );
    useEffect(() => {
        generateNodeRef.current = handleGenerateNode;
    }, [handleGenerateNode]);

    const handleRetryNode = useCallback(
        async (node: CanvasNodeData, imageId?: string, intent: "retry" | "resume" = "retry") => {
            if (isViewerRef.current) {
                message.warning(t("canvas.collabWatchMode.warnOwnerOnly"));
                return;
            }
            const saved = node.metadata || {};
            imageId ||= node.type === CanvasNodeType.Image ? saved.images?.find((image) => image.status === NODE_STATUS_ERROR)?.id || (saved.images?.length === 1 ? saved.images[0].id : undefined) : undefined;
            const retryTextId = node.type === CanvasNodeType.Text ? saved.texts?.find((text) => text.status === NODE_STATUS_ERROR)?.id || (saved.texts?.length === 1 ? saved.texts[0].id : undefined) : undefined;
            const imageSlot = imageId ? saved.images?.find((image) => image.id === imageId) : undefined;
            const textSlot = saved.texts?.find((text) => text.id === retryTextId);
            const candidateJobId = imageSlot ? imageSlot.jobId : textSlot ? textSlot.jobId : saved.jobId;
            const isResume = intent === "resume" && Boolean(candidateJobId);
            let context: NodeGenerationContext | null;
            try {
                context = await restoreGenerationContext(isResume && node.type === CanvasNodeType.Video ? { ...saved, generationReferences: [] } : saved);
            } catch (error) {
                message.error(error instanceof Error ? error.message : t("canvas.projectPage.referenceMissing"));
                setNodes((prev) => failCanvasGeneration(prev, { nodeId: node.id, sourceNodeId: saved.generationOriginNodeId, slotId: imageId || retryTextId, error, intent }));
                return;
            }
            if (!context) {
                message.error(t("canvas.projectPage.generationSnapshotMissing"));
                return;
            }
            const prompt = (context.prompt || "").trim();
            const mode: CanvasNodeGenerationMode = node.type === CanvasNodeType.Text ? "text" : node.type === CanvasNodeType.Video ? "video" : node.type === CanvasNodeType.Audio ? "audio" : "image";
            if (!prompt && (mode === "text" || mode === "audio")) {
                message.warning(t("canvas.projectPage.retryPromptMissing"));
                return;
            }
            const generationConfig = { ...buildGenerationConfig(effectiveConfig, node, mode), count: "1" };
            const videoTool = mode === "video" ? getVideoToolCategory(generationConfig, node) : undefined;
            if (!isAiConfigReady(generationConfig, generationConfig.model)) {
                openConfigDialog(true);
                return;
            }
            if (imageId && !imageSlot) {
                message.error(t("canvas.projectPage.generationSnapshotMissing"));
                return;
            }
            if (intent === "resume" && !isResume) {
                message.error(t("canvas.projectPage.generationSnapshotMissing"));
                return;
            }
            const resumeJobId = isResume ? candidateJobId : undefined;

            setNodes((prev) =>
                prev.map((item) =>
                    item.id === node.id
                        ? {
                              ...item,
                              metadata: {
                                  ...item.metadata,
                                  status: imageId ? (item.metadata?.status === "error" ? NODE_STATUS_LOADING : item.metadata?.status) : NODE_STATUS_LOADING,
                                  errorDetails: undefined,
                                  ...(isResume ? { jobId: resumeJobId } : { jobId: undefined }),
                                  isTimeout: undefined,
                                  images: item.metadata?.images?.map((image) =>
                                      image.id === imageId
                                          ? {
                                                ...image,
                                                status: NODE_STATUS_LOADING,
                                                errorDetails: undefined,
                                                isTimeout: undefined,
                                                ...(isResume ? { jobId: resumeJobId } : { jobId: undefined }),
                                            }
                                          : image,
                                  ),
                                  texts: item.metadata?.texts?.map((text) => text.id === retryTextId ? { ...text, status: NODE_STATUS_LOADING, errorDetails: undefined, isTimeout: undefined, jobId: resumeJobId } : text),
                              },
                          }
                        : item,
                ),
            );
            const controller = startGenerationRequest(node.id, node.id, node.id);
            const originConfigId = saved.generationOriginNodeId;

            try {
                if (mode === "text") {
                    let streamed = "";
                    let currentJobId = resumeJobId || "";
                    const answer = await requestImageQuestion(
                        generationConfig,
                        buildNodeResponseMessages({ ...context, prompt: context.prompt }),
                        (text) => {
                            streamed = text;
                            setNodes((prev) => prev.map((item) => (item.id === node.id ? { ...item, metadata: { ...item.metadata, ...(!retryTextId || item.metadata?.primaryTextId === retryTextId ? { content: text } : {}), texts: item.metadata?.texts?.map((slot) => slot.id === retryTextId ? { ...slot, content: text } : slot), status: NODE_STATUS_LOADING } } : item)));
                        },
                        {
                            signal: controller.signal,
                            jobId: resumeJobId,
                            onProgress: (status, detail) => {
                                setNodes((prev) => updateNodeGenerationProgress(prev, node.id, status, detail, retryTextId));
                                syncNodeTaskProgress(
                                    node.id,
                                    "text",
                                    node.title,
                                    node.metadata?.model || generationConfig.model,
                                    prompt.slice(0, 60),
                                    () => currentJobId,
                                    (id) => { currentJobId = id; },
                                    status,
                                    detail,
                                );
                            },
                        },
                    );
                    const content = answer || streamed;
                    syncNodeTaskSuccess(node.id, currentJobId, {
                        type: "text",
                        text: content,
                    });
                    setNodes((prev) =>
                        prev.map((item) =>
                            item.id === node.id
                                ? { ...item, metadata: { ...item.metadata, ...(!retryTextId || item.metadata?.primaryTextId === retryTextId ? { content } : {}), texts: item.metadata?.texts?.map((slot) => slot.id === retryTextId ? { ...slot, content, status: NODE_STATUS_SUCCESS, errorDetails: undefined, jobId: undefined, isTimeout: undefined } : slot), status: NODE_STATUS_SUCCESS, errorDetails: undefined, jobId: undefined, isTimeout: undefined } }
                                : item,
                        ),
                    );
                } else if (mode === "video") {
                    let currentJobId = resumeJobId || "";
                    if (videoTool && !isResume) validateVideoToolInputs(videoTool, context);
                    const video = await storeGeneratedVideo(
                        await requestVideoGeneration(generationConfig, prompt, context.referenceImages, {
                            signal: controller.signal,
                            channelId: generationConfig.channelId,
                            workflowId: generationConfig.workflowId,
                            videoMode: generationConfig.videoMode === "frame" ? "frame" : "omni",
                            model: videoTool ? undefined : node.metadata?.modelId,
                            firstFrame: videoTool ? undefined : context.referenceImages[0],
                            lastFrame: videoTool ? undefined : context.referenceImages[1],
                            referenceVideos: context.referenceVideos,
                            referenceAudios: context.referenceAudios,
                            jobId: resumeJobId,
                            onProgress: (status, detail) => {
                                setNodes((prev) => updateNodeGenerationProgress(prev, node.id, status, detail));
                                syncNodeTaskProgress(
                                    node.id,
                                    "video",
                                    node.title,
                                    node.metadata?.modelId || generationConfig.model,
                                    prompt.slice(0, 60),
                                    () => currentJobId,
                                    (id) => { currentJobId = id; },
                                    status,
                                    detail,
                                );
                            },
                        }),
                    );
                    syncNodeTaskSuccess(node.id, currentJobId, {
                        type: "video",
                        url: video.url,
                        storageKey: video.storageKey,
                    });
                    const videoSize = fitNodeSize(video.width || node.width, video.height || node.height, VIDEO_NODE_MAX_WIDTH, VIDEO_NODE_MAX_HEIGHT);
                    setNodes((prev) =>
                        prev.map((item) =>
                            item.id === node.id
                                ? {
                                      ...item,
                                      width: videoSize.width,
                                      height: videoSize.height,
                                      position: { x: item.position.x + item.width / 2 - videoSize.width / 2, y: item.position.y + item.height / 2 - videoSize.height / 2 },
                                      metadata: {
                                          ...item.metadata,
                                          ...videoMetadata(video),
                                          model: videoTool ? undefined : node.metadata?.model || generationConfig.model,
                                          modelId: videoTool ? undefined : node.metadata?.modelId || generationConfig.model,
                                          supportedTools: node.metadata?.supportedTools || getModelProfile(node.metadata?.modelId || generationConfig.model)?.supportedTools,
                                          status: NODE_STATUS_SUCCESS,
                                          errorDetails: undefined,
                                          jobId: undefined,
                                          isTimeout: undefined,
                                      },
                                  }
                                : item,
                        ),
                    );
                } else if (mode === "audio") {
                    let currentJobId = resumeJobId || "";
                    const duration = Number(node.metadata?.seconds || generationConfig.audioSeconds) || 60;
                    const initialSeed = node.metadata?.seed;
                    const modelId = node.metadata?.modelId || "audio-minimax-music-3";
                    const result = await requestAudioGeneration(generationConfig, prompt, {
                        signal: controller.signal,
                        jobId: resumeJobId,
                        onProgress: (status, detail) => {
                            setNodes((prev) => updateNodeGenerationProgress(prev, node.id, status, detail));
                            syncNodeTaskProgress(
                                node.id,
                                "audio",
                                node.title,
                                modelId,
                                prompt.slice(0, 60),
                                () => currentJobId,
                                (id) => { currentJobId = id; },
                                status,
                                detail,
                            );
                        },
                        duration,
                        seed: initialSeed,
                        model: modelId,
                        channelId: node.metadata?.channelId,
                        workflowId: node.metadata?.workflowId,
                    });
                    const audio = await storeGeneratedAudio(result.blob);
                    syncNodeTaskSuccess(node.id, currentJobId || result.jobId, {
                        type: "audio",
                        url: audio.url,
                        storageKey: audio.storageKey,
                    });
                    setNodes((prev) =>
                        prev.map((item) =>
                            item.id === node.id
                                ? {
                                      ...item,
                                      metadata: {
                                          ...item.metadata,
                                          ...audioMetadata(audio),
                                          status: NODE_STATUS_SUCCESS,
                                          errorDetails: undefined,
                                          jobId: result.jobId,
                                          isTimeout: undefined,
                                          seconds: String(duration),
                                          seed: result.seed,
                                          modelId,
                                          channelId: node.metadata?.channelId,
                                          workflowId: node.metadata?.workflowId,
                                      },
                                  }
                                : item,
                        ),
                    );
                } else {
                    const referenceImages = context.referenceImages;
                    const useEdit = saved.generationType === "edit" || referenceImages.length > 0;
                    const handleRetryProgress = (status: string, detail?: NodeGenerationProgressDetail) => {
                        setNodes((prev) => updateNodeGenerationProgress(prev, node.id, status, detail, imageId));
                    };
                    const snapshot = await taskEngine.submitNodeTask({
                        nodeId: node.id,
                        config: generationConfig,
                        prompt,
                        mode: "image",
                        size: resolveImageGenerationSize(generationConfig.size || node.metadata?.size, generationConfig.quality),
                        references: referenceImages.map((ref) => ({
                            id: ref.id,
                            type: "image",
                            dataUrl: ref.dataUrl,
                            url: ref.url,
                            width: ref.width,
                            height: ref.height,
                        })),
                        options: {
                            signal: controller.signal,
                            onProgress: (snap) => {
                                handleRetryProgress(snap.phase, {
                                    progressPct: snap.progressPct,
                                    progressNodeClassType: snap.progressNode?.classType,
                                    progressNodeStep: snap.progressNode?.step,
                                    progressNodeSteps: snap.progressNode?.steps,
                                    queuePosition: snap.queuePosition,
                                    jobId: snap.jobId,
                                });
                            },
                        },
                        metadata: {
                            nodeTitle: node.title,
                            nodeType: node.type,
                            modelName: generationConfig.model,
                            promptDigest: prompt.slice(0, 60),
                        },
                    });

                    const artifact = snapshot.artifacts?.find((a) => a.type === "image") || snapshot.artifacts?.[0];
                    if (!artifact || !("url" in artifact) || !artifact.url) {
                        throw new Error(snapshot.error || t("canvas.projectPage.generationFailed"));
                    }
                    const uploadedImage = artifact.storageKey
                        ? {
                              url: artifact.url,
                              storageKey: artifact.storageKey,
                              width: artifact.width || 0,
                              height: artifact.height || 0,
                              bytes: 0,
                              mimeType: "image/png",
                          }
                        : await uploadImage(artifact.url);
                    const imageConfig = NODE_DEFAULT_SIZE[CanvasNodeType.Image];
                    const retryImage: CanvasNodeImage = {
                        id: imageId || node.metadata?.primaryImageId || nanoid(),
                        status: NODE_STATUS_SUCCESS,
                        content: uploadedImage.url,
                        storageKey: uploadedImage.storageKey,
                        naturalWidth: uploadedImage.width,
                        naturalHeight: uploadedImage.height,
                        bytes: uploadedImage.bytes,
                        mimeType: uploadedImage.mimeType,
                        ...(snapshot.raw && typeof (snapshot.raw as { seed?: number }).seed === "number" ? { seed: (snapshot.raw as { seed: number }).seed } : {}),
                    };
                    const generationMetadata = buildImageGenerationMetadata(useEdit ? "edit" : "generation", generationConfig, saved.count || 1, referenceImages, retryImage.seed);
                    setNodes((prev) =>
                        prev.map((item) => {
                            if (item.id !== node.id) return item;
                            const makePrimary = !imageId || !item.metadata?.content;
                            const shouldLockFrame = Boolean(
                                item.metadata?.freeResize ||
                                isAspectRatioClose(item.width, item.height, uploadedImage.width, uploadedImage.height)
                            );
                            const edge = Math.max(item.width, item.height, CANVAS_NODE_MAX_BOUND);
                            const imageSize = shouldLockFrame
                                ? { width: item.width, height: item.height }
                                : fitNodeSize(uploadedImage.width, uploadedImage.height, edge, edge);
                            return {
                                ...item,
                                type: CanvasNodeType.Image,
                                ...(makePrimary ? { width: imageSize.width, height: imageSize.height, ...(shouldLockFrame ? {} : { position: { x: item.position.x + item.width / 2 - imageSize.width / 2, y: item.position.y + item.height / 2 - imageSize.height / 2 } }) } : {}),
                                metadata: {
                                    ...item.metadata,
                                    ...(makePrimary ? imageMetadata(uploadedImage) : { status: NODE_STATUS_SUCCESS }),
                                    images: item.metadata?.images?.map((current) => (current.id === retryImage.id ? retryImage : current)),
                                    primaryImageId: makePrimary ? retryImage.id : item.metadata?.primaryImageId,
                                    status: NODE_STATUS_SUCCESS,
                                    errorDetails: undefined,
                                    jobId: undefined,
                                    isTimeout: undefined,
                                    ...generationMetadata,
                                    generationReferences: saved.generationReferences,
                                    generationOriginNodeId: saved.generationOriginNodeId,
                                    count: saved.count || 1,
                                    ...(retryImage.seed !== undefined ? { seed: retryImage.seed } : {}),
                                },
                            };
                        }),
                    );
                }

                setNodes((prev) => settleCanvasGeneration(prev, { nodeId: node.id, sourceNodeId: originConfigId }));
            } catch (error) {
                const isCanceled = isGenerationCanceled(error);
                const activeTaskId = useTaskStore.getState().nodeTaskMap[node.id] || node.id;
                useTaskStore.getState().setTaskSnapshot(activeTaskId, {
                    jobId: activeTaskId,
                    phase: isCanceled ? "cancelled" : "error",
                    error: error instanceof Error ? error.message : String(error),
                }, node.id);
                if (isCanceled) return;
                const errorDetails = error instanceof Error ? error.message : t("canvas.projectPage.generationFailed");
                message.error(errorDetails);
                setNodes((prev) => failCanvasGeneration(prev, { nodeId: node.id, sourceNodeId: originConfigId, slotId: imageId || retryTextId, error, intent }));
            } finally {
                finishGenerationRequest(node.id, controller);
            }
        },
        [effectiveConfig, finishGenerationRequest, isAiConfigReady, message, openConfigDialog, startGenerationRequest, t],
    );

    const deleteBatchImage = useCallback((nodeId: string, imageId: string) => {
        const node = nodesRef.current.find((item) => item.id === nodeId);
        if ((node?.metadata?.images?.length || 0) <= 2) setExpandedBatchNodeIds((current) => new Set([...current].filter((id) => id !== nodeId)));
        setNodes((prev) =>
            prev.map((item) => {
                if (item.id !== nodeId) return item;
                const images = item.metadata?.images?.filter((image) => image.id !== imageId) || [];
                return { ...item, metadata: { ...item.metadata, images, count: images.length, primaryImageId: item.metadata?.primaryImageId === imageId ? images[0]?.id : item.metadata?.primaryImageId } };
            }),
        );
    }, []);

    const retryBatchImage = useCallback(
        (node: CanvasNodeData, imageId: string) => {
            const image = node.metadata?.images?.find((item) => item.id === imageId);
            const intent = Boolean(image?.jobId) ? "resume" : "retry";
            void handleRetryNode(node, imageId, intent);
        },
        [handleRetryNode],
    );

    const generateImageFromTextNode = useCallback(
        (node: CanvasNodeData) => {
            const prompt = (node.metadata?.content || node.metadata?.prompt || "").trim();
            if (!prompt) {
                message.warning(t("canvas.projectPage.emptyTextImage"));
                return;
            }
            const sourceNode = nodesRef.current.find((item) => item.id === node.id);
            if (!sourceNode) return;
            const nodeSize = getNodeSpec(CanvasNodeType.Config);
            const configTitle = generateNextNodeTitle(CanvasNodeType.Config, nodesRef.current);
            const configNode = createCanvasNode(
                CanvasNodeType.Config,
                {
                    x: sourceNode.position.x + sourceNode.width + 96 + nodeSize.width / 2,
                    y: sourceNode.position.y + sourceNode.height / 2,
                },
                {
                    prompt: "",
                    model: effectiveConfig.imageModel || effectiveConfig.model,
                    size: effectiveConfig.size,
                    count: getGenerationCount(effectiveConfig.canvasImageCount || effectiveConfig.count),
                },
                configTitle,
            );
            const connection = { id: nanoid(), fromNodeId: sourceNode.id, toNodeId: configNode.id, kind: "input" as const };
            const nextNodes = nodesRef.current.map((item) => (item.id === sourceNode.id ? { ...item, metadata: { ...item.metadata, content: prompt, prompt, status: NODE_STATUS_SUCCESS } } : item)).concat(configNode);
            const nextConnections = [...connectionsRef.current, connection];
            nodesRef.current = nextNodes;
            connectionsRef.current = nextConnections;
            setNodes(nextNodes);
            setConnections(nextConnections);
            setSelectedNodeIds(new Set([configNode.id]));
            setSelectedConnectionId(null);
            setDialogNodeId(configNode.id);
        },
        [effectiveConfig.canvasImageCount, effectiveConfig.count, effectiveConfig.imageModel, effectiveConfig.model, effectiveConfig.size, message, t],
    );


    // Memoize every callback and render function passed to CanvasNode.
    // CanvasNode uses React.memo, but new prop references would invalidate it on every render and rerender every node
    // during click, hover, or viewport changes, which is especially expensive for Markdown. These useCallback values
    // and their memoized map/handler dependencies remain stable during interaction, so unchanged nodes do not rerender.
    const handleNodeHoverStart = useCallback((nodeId: string) => {
        if (nodeDraggingRef.current) return;
        setHoveredNodeId(nodeId);
    }, []);
    const handleNodeHoverEnd = useCallback((nodeId: string) => {
        setHoveredNodeId((current) => (current === nodeId ? null : current));
    }, []);
    const handleNodeViewImage = useCallback((node: CanvasNodeData, imageId?: string) => {
        const canvasVideos = containerRef.current?.querySelectorAll<HTMLVideoElement>("video[data-canvas-video]");
        canvasVideos?.forEach((v) => {
            if (!v.paused) v.pause();
        });
        setPreviewNodeId(node.id);
        setPreviewImageId(imageId || null);
    }, []);
    const handleClosePreview = useCallback(() => {
        const canvasVideos = containerRef.current?.querySelectorAll<HTMLVideoElement>("video[data-canvas-video]");
        canvasVideos?.forEach((v) => {
            if (!v.paused) v.pause();
        });
        setPreviewNodeId(null);
        setPreviewImageId(null);
    }, []);
    const handleNodeRetry = useCallback(
        (node: CanvasNodeData) => {
            const failedSlot = node.metadata?.images?.find((image) => image.status === NODE_STATUS_ERROR) || node.metadata?.texts?.find((text) => text.status === NODE_STATUS_ERROR);
            const intent = Boolean(failedSlot ? failedSlot.jobId : node.metadata?.jobId) ? "resume" : "retry";
            void handleRetryNode(node, undefined, intent);
        },
        [handleRetryNode],
    );

    const interruptedNodes = useMemo(() => nodes.filter(hasInterruptedGeneration), [nodes]);
    const interruptedTaskCount = useMemo(() => countInterruptedTasks(interruptedNodes), [interruptedNodes]);
    const selectedInterruptedNodes = useMemo(
        () => nodes.filter((n) => selectedNodeIds.has(n.id) && hasInterruptedGeneration(n)),
        [nodes, selectedNodeIds],
    );

    const handleBatchRetryInterrupted = useCallback(
        async (targetNodes?: CanvasNodeData[], allowRetryFallback = false) => {
            const list = targetNodes && targetNodes.length > 0 ? targetNodes : interruptedNodes;
            if (list.length === 0) return;
            setIsResumingInterrupted(true);
            try {
                const tasks: Promise<void>[] = [];
                for (const node of list) {
                    const interruptedImages = node.metadata?.images?.filter(
                        (img) => img.status === "error" && isInterruptedGenerationError(img.errorDetails),
                    );
                    if (interruptedImages && interruptedImages.length > 0) {
                        for (const img of interruptedImages) {
                            const candidateJobId = img.jobId || node.metadata?.jobId;
                            if (candidateJobId) {
                                tasks.push(Promise.resolve(handleRetryNode(node, img.id, "resume")));
                            } else if (allowRetryFallback) {
                                tasks.push(Promise.resolve(handleRetryNode(node, img.id, "retry")));
                            }
                        }
                    } else {
                        const candidateJobId = node.metadata?.jobId;
                        if (candidateJobId) {
                            tasks.push(Promise.resolve(handleRetryNode(node, undefined, "resume")));
                        } else if (allowRetryFallback) {
                            tasks.push(Promise.resolve(handleRetryNode(node, undefined, "retry")));
                        }
                    }
                }
                if (tasks.length > 0) {
                    await Promise.allSettled(tasks);
                }
            } finally {
                setIsResumingInterrupted(false);
            }
        },
        [handleRetryNode, interruptedNodes],
    );

    // 画布加载自动认领已就绪任务产物 (Claim settled task results on canvas load)
    useEffect(() => {
        if (!projectLoaded || isViewerRef.current) return;

        setNodes((prevNodes) => {
            let hasChanged = false;
            const updated = prevNodes.map((node) => {
                const candidateJobId = node.metadata?.jobId;
                const candidateSlotJobIds = node.metadata?.images?.map((img) => img.jobId).filter(Boolean) as string[] || [];
                const allJobIds = [candidateJobId, ...candidateSlotJobIds].filter(Boolean) as string[];
                if (!allJobIds.length) return node;

                let nextNode = node;
                for (const jId of allJobIds) {
                    const snapshot = typeof taskEngine.claimTaskResult === "function" ? taskEngine.claimTaskResult(jId) : undefined;
                    if (snapshot && snapshot.phase === "success" && snapshot.artifacts?.length) {
                        const artifact = snapshot.artifacts[0];
                        if (artifact.type === "image" && artifact.url) {
                            hasChanged = true;
                            const slotId = node.metadata?.images?.find((img) => img.jobId === jId)?.id;
                            if (slotId) {
                                nextNode = {
                                    ...nextNode,
                                    metadata: {
                                        ...nextNode.metadata,
                                        images: nextNode.metadata?.images?.map((img) =>
                                            img.id === slotId
                                                ? {
                                                      ...img,
                                                      content: artifact.url,
                                                      storageKey: artifact.storageKey || img.storageKey,
                                                      status: NODE_STATUS_IDLE,
                                                      errorDetails: undefined,
                                                  }
                                                : img,
                                        ),
                                    },
                                };
                            } else if (!nextNode.metadata?.content || nextNode.metadata.status === NODE_STATUS_LOADING) {
                                nextNode = {
                                    ...nextNode,
                                    metadata: {
                                        ...nextNode.metadata,
                                        content: artifact.url,
                                        storageKey: artifact.storageKey || nextNode.metadata?.storageKey,
                                        status: NODE_STATUS_SUCCESS,
                                        errorDetails: undefined,
                                    },
                                };
                            }
                        } else if (artifact.type === "video" && artifact.url) {
                            hasChanged = true;
                            nextNode = {
                                ...nextNode,
                                metadata: {
                                    ...nextNode.metadata,
                                    content: artifact.url,
                                    storageKey: artifact.storageKey || nextNode.metadata?.storageKey,
                                    status: NODE_STATUS_SUCCESS,
                                    errorDetails: undefined,
                                },
                            };
                        } else if (artifact.type === "audio" && artifact.url) {
                            hasChanged = true;
                            nextNode = {
                                ...nextNode,
                                metadata: {
                                    ...nextNode.metadata,
                                    content: artifact.url,
                                    storageKey: artifact.storageKey || nextNode.metadata?.storageKey,
                                    status: NODE_STATUS_SUCCESS,
                                    errorDetails: undefined,
                                },
                            };
                        } else if (artifact.type === "text" && artifact.text) {
                            hasChanged = true;
                            nextNode = {
                                ...nextNode,
                                metadata: {
                                    ...nextNode.metadata,
                                    content: artifact.text,
                                    status: NODE_STATUS_SUCCESS,
                                    errorDetails: undefined,
                                },
                            };
                        }
                    }
                }
                return nextNode;
            });
            return hasChanged ? updated : prevNodes;
        });
    }, [projectLoaded]);

    // 页面刷新中断任务自动恢复机制：页面加载完成后，若检测到存在刷新中断任务，自动无感触发接续恢复
    useEffect(() => {
        if (!projectLoaded || autoResumeTriggered || isViewerRef.current) return;
        if (interruptedTaskCount > 0) {
            setAutoResumeTriggered(true);
            void (async () => {
                await handleBatchRetryInterrupted();
                setTimeout(() => {
                    const remaining = countInterruptedTasks(nodesRef.current.filter(hasInterruptedGeneration));
                    if (remaining > 0) {
                        setAutoResumeFailed(true);
                    }
                }, 500);
            })();
        }
    }, [projectLoaded, autoResumeTriggered, interruptedTaskCount, handleBatchRetryInterrupted]);
    const handleNodeContextMenu = useCallback((event: ReactMouseEvent, nodeId: string) => {
        event.preventDefault();
        event.stopPropagation();
        setContextMenu({ type: "node", x: event.clientX, y: event.clientY, nodeId });
    }, []);

    const renderNodePanel = useCallback(
        (panelNode: CanvasNodeData) =>
            getNodeDefinition(panelNode.type)?.Panel ? (
                renderPluginPanel(panelNode)
            ) : panelNode.type === CanvasNodeType.Config ? (
                <CanvasConfigComposer
                    nodeId={panelNode.id}
                    nodes={nodes}
                    value={panelNode.metadata?.composerContent ?? panelNode.metadata?.prompt ?? ""}
                    inputs={configInputsById.get(panelNode.id) || []}
                    connectedNodes={connectedNodesByNodeId.get(panelNode.id) || []}
                    onChange={(composerContent) => handleConfigNodeChange(panelNode.id, { composerContent })}
                    onClose={() => setDialogNodeId(null)}
                    onDisconnectReference={disconnectNodeReference}
                    onStartReferenceSelection={startNodeReferenceSelection}
                    onReorderReferences={reorderNodeReferences}
                    onLocateNode={focusNode}
                />
            ) : (
                <CanvasNodePromptPanel
                    node={panelNode}
                    nodes={nodes}
                    isRunning={runningNodeIds.has(panelNode.id)}
                    mentionReferences={mentionReferencesByNodeId.get(panelNode.id) || EMPTY_REFERENCES}
                    connectedNodes={connectedNodesByNodeId.get(panelNode.id) || []}
                    onPromptChange={handleNodePromptChange}
                    onConfigChange={handleConfigNodeChange}
                    onGenerate={handleGenerateNode}
                    onStop={confirmStopGeneration}
                    onDisconnectReference={disconnectNodeReference}
                    onConnectReference={connectNodeReference}
                    onStartReferenceSelection={startNodeReferenceSelection}
                    onReorderReferences={reorderNodeReferences}
                    onLocateNode={focusNode}
                    modeOverride={getNodeDefinition(panelNode.type)?.useBuiltinPanel?.mode}
                    onSettingsOpenChange={(open) => {
                        setNodeImageSettingsOpen(open);
                        if (open) setToolbarNodeId(null);
                    }}
                />
            ),
        [configInputsById, confirmStopGeneration, connectNodeReference, connectedNodesByNodeId, disconnectNodeReference, focusNode, handleConfigNodeChange, handleGenerateNode, handleNodePromptChange, mentionReferencesByNodeId, nodes, renderPluginPanel, reorderNodeReferences, runningNodeIds, startNodeReferenceSelection],
    );

    const renderNodeContentPanel = useCallback(
        (contentNode: CanvasNodeData) => (
            <CanvasConfigNodePanel
                node={contentNode}
                isRunning={runningNodeIds.has(contentNode.id)}
                inputSummary={getInputSummary(configInputsById.get(contentNode.id) || [])}
                onConfigChange={handleConfigNodeChange}
                onComposerToggle={() => setDialogNodeId((current) => (current === contentNode.id ? null : contentNode.id))}
                onStop={confirmStopGeneration}
                onGenerate={(nodeId) => {
                    const target = nodesRef.current.find((item) => item.id === nodeId);
                    void handleGenerateNode(nodeId, target?.metadata?.generationMode || "image", target?.metadata?.composerContent ?? target?.metadata?.prompt ?? "");
                }}
            />
        ),
        [configInputsById, confirmStopGeneration, handleConfigNodeChange, handleGenerateNode, runningNodeIds],
    );

    const visibleToolbarNode = isNodeDragging || isNodeResizing || nodeImageSettingsOpen || expandedBatchNodeIds.has(toolbarNode?.id || "") || editingTitleNodeId === toolbarNode?.id ? null : toolbarNode;

    const handleCancelAllFromTaskCenter = useCallback(() => {
        const runningIds = Array.from(generationRequestsRef.current.keys());
        runningIds.forEach((id) => stopGenerationByRunningId(id));
    }, [stopGenerationByRunningId]);

    const handleRetryFromTaskCenter = useCallback((record: TaskItemRecord) => {
        void handleGenerateNode(record.nodeId, (record.nodeType as CanvasNodeGenerationMode) || "image", "", "repeat");
    }, [handleGenerateNode]);

    if (!projectLoaded) return <CanvasRefreshShell />;

    return (
        <main className="flex h-full min-h-0 overflow-hidden" style={{ background: theme.canvas.background, color: theme.node.text }}>
            <CanvasSidePanel
                nodes={nodes}
                selectedNodeIds={selectedNodeIds}
                onFocusNode={focusNode}
                onPreviewNode={setPreviewNodeId}
                onInsertAsset={handleAssetInsert}
                onTitleChange={handleNodeTitleChange}
                projectTitle={currentProject?.title}
            />
            <section className="relative min-w-0 flex-1 overflow-hidden">
                <CanvasTopBar
                    title={currentProject?.title || t("canvas.projectPage.untitledCanvas")}
                    titleDraft={titleDraft}
                    isTitleEditing={titleEditing}
                    onTitleDraftChange={setTitleDraft}
                    onStartTitleEditing={startTitleEditing}
                    onFinishTitleEditing={finishTitleEditing}
                    onCancelTitleEditing={() => setTitleEditing(false)}
                    canUndo={historyState.canUndo}
                    canRedo={historyState.canRedo}
                    onHome={() => navigate("/")}
                    onProjects={() => navigate("/canvas")}
                    onCreateProject={createAndOpenProject}
                    onDeleteProject={deleteCurrentProject}
                    onExportProject={exportCurrentProject}
                    onOpenAssetPicker={() => setAssetPickerOpen(true)}
                    onImportImage={() => handleUploadRequest()}
                    onOpenPlugins={() => setPluginManagerOpen(true)}
                    onUndo={undoCanvas}
                    onRedo={redoCanvas}
                    agentOpen={agentPanelOpen}
                    compactAgentStatus={{ connected: localAgentConnected, enabled: localAgentEnabled, activity: localAgentActivity }}
                    onToggleAgent={toggleAgentPanel}
                    onLocateNode={focusNode}
                    onRetryTask={handleRetryFromTaskCenter}
                    onCancelTask={stopGenerationByRunningId}
                    onCancelAll={handleCancelAllFromTaskCenter}
                />

                {!interruptedBannerDismissed && interruptedTaskCount > 0 && !isViewer ? (
                    <CanvasInterruptedBanner
                        count={interruptedTaskCount}
                        resuming={isResumingInterrupted}
                        failed={autoResumeFailed && !isResumingInterrupted}
                        onResumeAll={() => void handleBatchRetryInterrupted(undefined, true)}
                        onDismiss={() => setInterruptedBannerDismissed(true)}
                    />
                ) : null}

                <InfiniteCanvas
                    containerRef={containerRef}
                    viewport={viewport}
                    tool={canvasTool}
                    backgroundMode={backgroundMode}
                    onViewportChange={(next) => {
                        setViewport(next);
                        setContextMenu(null);
                    }}
                    onCanvasMouseDown={(event) => {
                        if (!referencePickerNodeId) handleCanvasMouseDown(event);
                    }}
                    onCanvasDeselect={referencePickerNodeId ? undefined : deselectCanvas}
                    onCanvasDoubleClick={(event) => {
                        if (referencePickerNodeId) return;
                        setContextMenu(null);
                        setNodeCreatePosition(screenToCanvas(event.clientX, event.clientY));
                    }}
                    onContextMenu={preventCanvasContextMenu}
                    onDrop={handleDrop}
                >
                    <svg className="absolute left-0 top-0 h-[10000px] w-[10000px] overflow-visible" style={{ pointerEvents: "none", transform: "translateZ(0)", zIndex: 0 }}>
                        {connections
                            .map((connection) => {
                                const from = nodeById.get(connection.fromNodeId);
                                const to = nodeById.get(connection.toNodeId);
                                if (!from || !to) return null;

                                return (
                                    <ConnectionPath
                                        key={connection.id}
                                        connection={connection}
                                        from={from}
                                        to={to}
                                        viewport={viewport}
                                        active={selectedConnectionId === connection.id || relatedHighlight.connectionIds.has(connection.id)}
                                        isSelected={selectedConnectionId === connection.id}
                                        invalid={invalidConnectionIds.has(connection.id)}
                                        onSelect={(event) => {
                                            setSelectedConnectionId(connection.id);
                                            setSelectedNodeIds(new Set());
                                            setContextMenu(null);
                                        }}
                                        onDisconnect={() => {
                                            deleteConnection(connection.id);
                                        }}
                                        onContextMenu={(event) => {
                                            setSelectedConnectionId(connection.id);
                                            setSelectedNodeIds(new Set());
                                            setContextMenu({ type: "connection", x: event.clientX, y: event.clientY, connectionId: connection.id });
                                        }}
                                    />
                                );
                            })}
                        {connectingParams ? (
                            <ActiveConnectionPath
                                node={nodeById.get(connectingParams.nodeId)}
                                nodes={
                                    selectedNodeIdsRef.current.has(connectingParams.nodeId) && selectedNodeIdsRef.current.size > 1
                                        ? Array.from(selectedNodeIdsRef.current).map((id) => nodeById.get(id)!).filter(Boolean)
                                        : undefined
                                }
                                handle={connectingParams}
                                mouseWorld={mouseWorld}
                                target={connectionTargetNodeId ? nodeById.get(connectionTargetNodeId) : undefined}
                            />
                        ) : null}
                        {laserCutLine ? (
                            <g style={{ pointerEvents: "none" }}>
                                <line
                                    x1={laserCutLine.start.x}
                                    y1={laserCutLine.start.y}
                                    x2={laserCutLine.end.x}
                                    y2={laserCutLine.end.y}
                                    stroke="#ef4444"
                                    strokeWidth={2.5}
                                    strokeDasharray="5,4"
                                    style={{
                                        filter: "drop-shadow(0 0 6px rgba(239, 68, 68, 0.85)) drop-shadow(0 0 12px rgba(239, 68, 68, 0.45))",
                                    }}
                                />
                                <circle cx={laserCutLine.start.x} cy={laserCutLine.start.y} r={3.5} fill="#ef4444" />
                                <circle cx={laserCutLine.end.x} cy={laserCutLine.end.y} r={3.5} fill="#ef4444" />
                            </g>
                        ) : null}
                        <CanvasAlignmentGuides guides={alignmentGuides} viewportScale={viewport.k} />
                    </svg>

                    {visibleNodes.map((node) => (
                        <CanvasNode
                            key={node.id}
                            data={node}
                            scale={viewport.k}
                            isSelected={selectedNodeIds.has(node.id)}
                            hasMultipleSelected={selectedNodeIds.size > 1}
                            isRelated={relatedHighlight.nodeIds.has(node.id)}
                            isFocusRelated={activeNodeId === node.id}
                            isConnectionTarget={connectionTargetNodeId === node.id}
                            isConnectionRejected={connectionRejectedNodeId === node.id}
                            hasInvalidConnections={connections.some((c) => c.toNodeId === node.id && invalidConnectionIds.has(c.id))}
                            isConnecting={Boolean(connectingParams)}
                            referenceSelectionState={!referencePickerNodeId ? undefined : node.id === referencePickerNodeId ? "target" : referenceConnectedNodeIds.has(node.id) || !isCanvasReferenceNode(node, nodes) ? "disabled" : "available"}
                            groupChildCount={groupChildCountById.get(node.id) || 0}
                            isGroupDropTarget={dropTargetGroupId === node.id}
                            batchExpanded={expandedBatchNodeIds.has(node.id)}
                            showImageInfo={showImageInfo}
                            mentionReferences={mentionReferencesByNodeId.get(node.id) || EMPTY_REFERENCES}
                            pluginHost={pluginHost}
                            registryVersion={nodeRegistryVersion}
                            renderNodeContent={renderNodeContentPanel}
                            onMouseDown={handleNodeMouseDown}
                            onSelectCapture={handleNodeSelectCapture}
                            onHoverStart={handleNodeHoverStart}
                            onHoverEnd={handleNodeHoverEnd}
                            onConnectStart={handleConnectStart}
                            onConnectClick={handleConnectClick}
                            onResizeStart={handleNodeResizeStart}
                            onResize={handleNodeResize}
                            onResizeEnd={handleNodeResizeEnd}
                            onContentChange={handleNodeContentChange}
                            onTitleChange={handleNodeTitleChange}
                            onEditingTitleChange={handleNodeEditingTitleChange}
                            onToggleBatch={toggleBatchExpanded}
                            onSetBatchPrimary={setBatchPrimary}
                            onDuplicateBatchImage={duplicateBatchImage}
                            onDownloadBatchImage={downloadBatchImage}
                            onRetryBatchImage={retryBatchImage}
                            onDeleteBatchImage={deleteBatchImage}
                            onRetry={handleNodeRetry}
                            onViewImage={handleNodeViewImage}
                            onSelectReference={selectNodeReference}
                            onSelectGroupChildren={handleSelectGroupChildren}
                            onContextMenu={handleNodeContextMenu}
                        />
                    ))}

                    {selectedNodeIds.size > 1 && !selectionBox && !isNodeDragging ? (
                        <CanvasMultiSelectionOverlay
                            selectedNodes={nodes.filter((n) => selectedNodeIds.has(n.id))}
                            mouseWorldY={mouseWorld.y}
                            scale={viewport.k}
                            isConnecting={Boolean(connectingParams)}
                            onConnectStart={handleConnectStart}
                            onClickPlus={handleMultiSelectClickPlus}
                        />
                    ) : null}

                    {referencePickerNodeId ? <button type="button" className="absolute left-1/2 top-4 z-[90] -translate-x-1/2 rounded-full border px-4 py-2 text-sm font-medium shadow-lg backdrop-blur" style={{ background: theme.toolbar.panel, borderColor: theme.toolbar.border }} onClick={exitNodeReferenceSelection}>{t("canvas.references.selectingHint")}</button> : null}

                    {selectionBox ? (
                        <svg
                            className="pointer-events-none absolute z-[100] overflow-visible"
                            style={{
                                left: Math.min(selectionBox.startWorldX, selectionBox.currentWorldX),
                                top: Math.min(selectionBox.startWorldY, selectionBox.currentWorldY),
                                width: Math.abs(selectionBox.currentWorldX - selectionBox.startWorldX),
                                height: Math.abs(selectionBox.currentWorldY - selectionBox.startWorldY),
                            }}
                        >
                            <rect width="100%" height="100%" fill={theme.canvas.selectionFill} stroke={theme.canvas.selectionStroke} strokeOpacity={0.55} strokeWidth={1 / viewport.k} strokeDasharray={`${6 / viewport.k} ${4 / viewport.k}`} />
                        </svg>
                    ) : null}
                    <CanvasCollabCursors />
                    <CanvasCollabSelectionOutlines nodes={nodes} />
                </InfiniteCanvas>

                {pendingConnectionCreate ? (
                    <ConnectionCreateMenu
                        pending={pendingConnectionCreate}
                        viewport={viewport}
                        onCreate={(type) => createConnectedNode(type, pendingConnectionCreate)}
                        onClose={cancelPendingConnectionCreate}
                    />
                ) : null}
                {nodeCreatePosition ? (
                    <NodeCreateMenu
                        position={nodeCreatePosition}
                        viewport={viewport}
                        onCreate={(type) => {
                            createNode(type, nodeCreatePosition);
                            setNodeCreatePosition(null);
                        }}
                        onClose={() => setNodeCreatePosition(null)}
                    />
                ) : null}

                <CanvasNodeHoverToolbar
                    node={visibleToolbarNode}
                    viewport={viewport}
                    canvasSize={size}
                    extraTools={toolbarNode ? buildNodeToolbarItems(toolbarNode) : undefined}
                    onKeep={keepNodeToolbar}
                    onLeave={hideNodeToolbar}
                    onInfo={(node) => setInfoNodeId(node.id)}
                    onDecreaseFont={(node) => handleFontSizeChange(node.id, Math.max(10, (node.metadata?.fontSize || 14) - 2))}
                    onIncreaseFont={(node) => handleFontSizeChange(node.id, Math.min(32, (node.metadata?.fontSize || 14) + 2))}
                    onToggleDialog={(node) => setDialogNodeId((current) => (current === node.id ? null : node.id))}
                    onGenerateImage={generateImageFromTextNode}
                    onUpload={(node) => handleUploadRequest(node.id)}
                    onDownload={downloadNodeImage}
                    onSaveAsset={(node) => void saveNodeAsset(node)}
                    onMaskEdit={(node) => setMaskEditNodeId(node.id)}
                    onCrop={(node) => setCropNodeId(node.id)}
                    onSplit={(node) => setSplitNodeId(node.id)}
                    onUpscale={(node) => setUpscaleNodeId(node.id)}
                    onViewImage={handleNodeViewImage}
                    onReversePrompt={createImageReversePromptNodes}
                    onFaceRefine={handleOpenFaceRefineModal}
                    onDepthVideo={handleOpenDepthVideoModal}
                    onSeparateAudio={handleSeparateAudio}
                    onRetry={handleNodeRetry}
                    onToggleFreeResize={(node) => toggleNodeFreeResize(node.id)}
                    onDelete={(node) => confirmDeleteNodes(new Set([node.id]))}
                    onSelectGroupChildren={(node) => handleSelectGroupChildren(node.id)}
                    onCaptureGroupNodes={(node) => handleCaptureGroupNodes(node.id)}
                    onFitGroup={(node) => handleFitGroup(node.id)}
                    onUngroup={(node) => ungroupSelected(node.id)}
                />

                <CanvasNodeInspectorOverlay
                    node={!isViewer && !isNodeDragging && !isNodeResizing && !selectionBox && inspectorNode && inspectorNode.type !== CanvasNodeType.Group && !getNodeDefinition(inspectorNode.type)?.hidePanel ? inspectorNode : null}
                    viewport={viewport}
                    toolbarNode={toolbarNode}
                    canvasSize={size}
                    renderPanel={renderNodePanel}
                />

                {isViewer ? (
                    <div
                        className="pointer-events-auto absolute bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-2.5 shadow-lg backdrop-blur"
                        style={{
                            background: theme.toolbar.panel,
                            border: `1px solid ${theme.toolbar.border}`,
                            color: theme.node.text,
                        }}
                    >
                        <span className="flex items-center gap-2 text-xs font-medium">
                            <span className="relative flex size-2">
                                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                            </span>
                            <span>{t("canvas.collabWatchMode.badge")}</span>
                        </span>
                        <span className="h-4 w-px bg-stone-300 dark:bg-stone-700" />
                        <span className="text-xs opacity-60">{t("canvas.collabWatchMode.tip")}</span>
                    </div>
                ) : (
                    <CanvasToolbar
                        selectedCount={selectedNodeIds.size}
                        interruptedSelectedCount={selectedInterruptedNodes.length}
                        canvasTool={canvasTool}
                        canUndo={historyState.canUndo}
                        canRedo={historyState.canRedo}
                        backgroundMode={backgroundMode}
                        showImageInfo={showImageInfo}
                        onAddImage={() => createNode(CanvasNodeType.Image)}
                        onAddVideo={() => createNode(CanvasNodeType.Video)}
                        onAddAudio={() => createNode(CanvasNodeType.Audio)}
                        onAddText={() => createNode(CanvasNodeType.Text)}
                        onAddConfig={() => createNode(CanvasNodeType.Config)}
                        onAddGroup={groupSelectedNodes}
                        onAddExtensionNode={(type) => createNode(type)}
                        onUndo={undoCanvas}
                        onRedo={redoCanvas}
                        onUpload={() => handleUploadRequest()}
                        onDelete={() => confirmDeleteNodes(new Set(selectedNodeIds))}
                        onClear={() => setClearConfirmOpen(true)}
                        onRetryInterrupted={() => void handleBatchRetryInterrupted(selectedInterruptedNodes, true)}
                        onCanvasToolChange={setCanvasTool}
                        onBackgroundModeChange={setBackgroundMode}
                        onShowImageInfoChange={setShowImageInfo}
                    />
                )}

                {isMiniMapOpen ? <Minimap nodes={nodes} viewport={viewport} viewportSize={size} onViewportChange={setViewport} /> : null}

                <CanvasZoomControls scale={viewport.k} onScaleChange={setZoomScale} onReset={resetViewport} isMiniMapOpen={isMiniMapOpen} onToggleMiniMap={() => setIsMiniMapOpen((value) => !value)} />

                {contextMenu ? (
                    <CanvasNodeContextMenu
                        menu={contextMenu}
                        canCaptureVideoFrame={contextMenuNode?.type === CanvasNodeType.Video && Boolean(contextMenuNode.metadata?.content)}
                        isGroupNode={contextMenuNode?.type === CanvasNodeType.Group}
                        canGroupSelection={selectedNodeIds.size > 1 || (selectedNodeIds.size === 1 && contextMenuNode?.type !== CanvasNodeType.Group)}
                        canSplitBatchImages={contextMenuNode?.type === CanvasNodeType.Image && (contextMenuNode.metadata?.images?.length || 0) > 1}
                        onClose={() => setContextMenu(null)}
                        onCaptureVideoFrame={(position) => {
                            if (contextMenu.type !== "node") return;
                            void captureVideoNodeFrame(contextMenu.nodeId, position);
                        }}
                        onSplitBatchImages={() => {
                            if (contextMenuNode) handleSplitBatchImages(contextMenuNode);
                        }}
                        onDuplicate={() => {
                            if (contextMenu.type !== "node") return;
                            duplicateNode(contextMenu.nodeId);
                            setContextMenu(null);
                        }}
                        onGroup={() => {
                            groupSelectedNodes();
                            setContextMenu(null);
                        }}
                        onUngroup={() => {
                            if (contextMenuNode) ungroupSelected(contextMenuNode.id);
                            setContextMenu(null);
                        }}
                        onSelectGroupChildren={() => {
                            if (contextMenuNode) handleSelectGroupChildren(contextMenuNode.id);
                            setContextMenu(null);
                        }}
                        onCaptureGroupNodes={() => {
                            if (contextMenuNode) handleCaptureGroupNodes(contextMenuNode.id);
                            setContextMenu(null);
                        }}
                        onFitGroup={() => {
                            if (contextMenuNode) handleFitGroup(contextMenuNode.id);
                            setContextMenu(null);
                        }}
                        onDelete={() => {
                            if (contextMenu.type === "node") {
                                const targetIds = selectedNodeIds.has(contextMenu.nodeId)
                                    ? new Set(selectedNodeIds)
                                    : new Set([contextMenu.nodeId]);
                                confirmDeleteNodes(targetIds);
                            } else {
                                deleteConnection(contextMenu.connectionId);
                            }
                            setContextMenu(null);
                        }}
                    />
                ) : null}

                <input ref={imageInputRef} type="file" multiple accept="image/*,video/*,audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav" className="hidden" onChange={handleImageInputChange} />

                <CanvasNodeInfoModal node={infoNode} open={Boolean(infoNode)} onClose={() => setInfoNodeId(null)} />
                <CanvasPluginManagerModal open={pluginManagerOpen} onClose={() => setPluginManagerOpen(false)} />

                {cropNode?.metadata?.content ? <CanvasNodeCropDialog dataUrl={cropNode.metadata.content} open={Boolean(cropNode)} onClose={() => setCropNodeId(null)} onConfirm={(crop) => void cropImageNode(cropNode!, crop)} /> : null}

                {maskEditNode?.metadata?.content ? (
                    <CanvasNodeMaskEditDialog
                        dataUrl={maskEditNode.metadata.content}
                        open={Boolean(maskEditNode)}
                        onClose={() => setMaskEditNodeId(null)}
                        onConfirm={(payload) => void maskEditImageNode(maskEditNode!, payload)}
                        inpaintOptions={inpaintOptions}
                        defaultModel={effectiveConfig.imageModel}
                        defaultChannelId={maskEditNode.metadata.channelId}
                        defaultWorkflowId={maskEditNode.metadata.workflowId}
                    />
                ) : null}

                {splitNode?.metadata?.content ? <CanvasNodeSplitDialog dataUrl={splitNode.metadata.content} open={Boolean(splitNode)} onClose={() => setSplitNodeId(null)} onConfirm={(params) => void splitImageNode(splitNode!, params)} /> : null}

                {upscaleNode?.metadata?.content ? (
                    <CanvasNodeUpscaleDialog dataUrl={upscaleNode.metadata.content} open={Boolean(upscaleNode)} onClose={() => setUpscaleNodeId(null)} onConfirm={(params) => void upscaleImageNode(upscaleNode!, params)} />
                ) : null}

                <CanvasFaceRefineModal
                    open={Boolean(faceRefineNode)}
                    node={faceRefineNode}
                    upstreamImageNodes={faceRefineUpstreamImages}
                    onClose={() => setFaceRefineNode(null)}
                    onConfirm={(payload) => {
                        if (faceRefineNode) {
                            void handleExecuteFaceRefine(faceRefineNode, payload);
                        }
                    }}
                />

                <CanvasDepthVideoModal
                    open={Boolean(depthVideoNode)}
                    node={depthVideoNode}
                    onClose={() => setDepthVideoNode(null)}
                    onConfirm={(payload) => {
                        if (depthVideoNode) {
                            void handleExecuteDepthVideo(depthVideoNode, payload);
                        }
                    }}
                />

                <Modal
                    title={previewNode?.type === CanvasNodeType.Video ? t("canvas.projectPage.videoDetails") : t("canvas.projectPage.imageDetails")}
                    open={Boolean(previewContent)}
                    centered
                    destroyOnHidden
                    onCancel={handleClosePreview}
                    footer={null}
                    width="auto"
                    styles={{ body: { padding: 0, display: "flex", justifyContent: "center", alignItems: "center", maxHeight: "80vh" } }}
                >
                    {previewContent ? (
                        previewNode?.type === CanvasNodeType.Video ? (
                            <CanvasPreviewVideo src={previewContent} />
                        ) : (
                            <img src={previewContent} alt={previewNode?.title || t("assets.kinds.image")} style={{ maxWidth: "100%", maxHeight: "80vh", objectFit: "contain" }} />
                        )
                    ) : null}
                </Modal>

                <Modal
                    title={t("canvas.projectPage.clearTitle")}
                    open={clearConfirmOpen}
                    centered
                    onCancel={() => setClearConfirmOpen(false)}
                    footer={
                        <>
                            <Button onClick={() => setClearConfirmOpen(false)}>{t("common.cancel")}</Button>
                            <Button danger type="primary" onClick={clearCanvas}>
                                {t("canvas.projectPage.clear")}
                            </Button>
                        </>
                    }
                >
                    <p className="text-sm opacity-60">{t("canvas.projectPage.clearDescription")}</p>
                </Modal>

                {deleteConfirmNodes ? (
                    <Modal
                        title={
                            deleteConfirmNodes.size > 1
                                ? t("canvas.node.confirmDeleteMultipleTitle", { count: deleteConfirmNodes.size })
                                : t("canvas.node.confirmDeleteSingleTitle")
                        }
                        open={true}
                        centered
                        destroyOnHidden
                        onCancel={(e) => {
                            e?.stopPropagation();
                            setDeleteConfirmNodes(null);
                        }}
                        footer={
                            <>
                                <Button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteConfirmNodes(null);
                                    }}
                                >
                                    {t("common.cancel")}
                                </Button>
                                <Button
                                    danger
                                    type="primary"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleConfirmDeleteNodes();
                                    }}
                                >
                                    {t("common.delete")}
                                </Button>
                            </>
                        }
                    >
                        <p className="text-sm opacity-60">
                            {deleteConfirmNodes.size > 1
                                ? t("canvas.node.confirmDeleteMultipleContent", { count: deleteConfirmNodes.size })
                                : t("canvas.node.confirmDeleteSingleContent")}
                        </p>
                    </Modal>
                ) : null}

                <AssetPickerModal open={assetPickerOpen} onInsert={handleAssetInsert} onClose={() => setAssetPickerOpen(false)} />
                <CanvasCollabModal
                    projectId={projectId}
                    projectTitle={currentProject?.title || ""}
                    onStartCollab={handleStartCollab}
                    onStopCollab={handleStopCollab}
                />
            </section>
        </main>
    );
}
