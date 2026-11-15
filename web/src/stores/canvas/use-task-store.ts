import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { localForageStorage } from "@/lib/localforage-storage";
import type { TaskSnapshot } from "@/services/api/task/types";

export interface TaskItemRecord {
    taskId: string;
    nodeId: string;
    nodeTitle?: string;
    nodeType?: "image" | "video" | "text" | "audio" | string;
    modelName?: string;
    promptDigest?: string;
    createdAt: number;
    settledAt?: number;
    snapshot: TaskSnapshot;
}

export interface TaskQueueSummary {
    activeCount: number;
    runningCount: number;
    pendingCount: number;
    errorCount: number;
    hasError: boolean;
    totalCount: number;
}

export interface TaskQueueLists {
    activeList: TaskItemRecord[];
    completedList: TaskItemRecord[];
}

function isTerminalPhase(phase?: TaskSnapshot["phase"]): boolean {
    return phase === "success" || phase === "error" || phase === "cancelled" || phase === "lost";
}

let lastSummaryRecords: Record<string, TaskItemRecord> | null = null;
let cachedSummary: TaskQueueSummary = {
    activeCount: 0,
    runningCount: 0,
    pendingCount: 0,
    errorCount: 0,
    hasError: false,
    totalCount: 0,
};

let lastListRecords: Record<string, TaskItemRecord> | null = null;
let cachedLists: TaskQueueLists = {
    activeList: [],
    completedList: [],
};

function computeQueueSummary(taskRecords: Record<string, TaskItemRecord>): TaskQueueSummary {
    if (taskRecords === lastSummaryRecords) return cachedSummary;
    const records = Object.values(taskRecords);
    let runningCount = 0;
    let pendingCount = 0;
    let errorCount = 0;

    for (const record of records) {
        const phase = record.snapshot?.phase;
        if (phase === "running") runningCount++;
        else if (phase === "pending") pendingCount++;
        else if (phase === "error") errorCount++;
    }

    lastSummaryRecords = taskRecords;
    cachedSummary = {
        totalCount: records.length,
        runningCount,
        pendingCount,
        activeCount: runningCount + pendingCount,
        errorCount,
        hasError: errorCount > 0,
    };
    return cachedSummary;
}

function computeQueueLists(taskRecords: Record<string, TaskItemRecord>): TaskQueueLists {
    if (taskRecords === lastListRecords) return cachedLists;
    const records = Object.values(taskRecords);
    const activeList: TaskItemRecord[] = [];
    const completedList: TaskItemRecord[] = [];

    for (const record of records) {
        const phase = record.snapshot?.phase;
        if (phase === "pending" || phase === "running") {
            activeList.push(record);
        } else {
            completedList.push(record);
        }
    }

    activeList.sort((a, b) => b.createdAt - a.createdAt);
    completedList.sort((a, b) => (b.settledAt || b.createdAt) - (a.settledAt || a.createdAt));

    lastListRecords = taskRecords;
    cachedLists = { activeList, completedList };
    return cachedLists;
}

export interface TaskStoreState {
    hydrated: boolean;
    activeTasks: Record<string, TaskSnapshot>;
    nodeTaskMap: Record<string, string>;
    taskRecords: Record<string, TaskItemRecord>;
    setTaskSnapshot: (taskId: string, snapshot: TaskSnapshot, nodeId?: string) => void;
    recordTask: (record: Omit<TaskItemRecord, "snapshot"> & { snapshot?: TaskSnapshot }) => void;
    updateTaskRecord: (taskId: string, patch: Partial<TaskItemRecord>) => void;
    removeTask: (taskId: string) => void;
    clearNodeTask: (nodeId: string) => void;
    clearCompletedTasks: () => void;
    clearAllTasks: () => void;
    getTaskSnapshot: (taskId: string) => TaskSnapshot | undefined;
    getTaskByNodeId: (nodeId: string) => TaskSnapshot | undefined;
    getTaskRecord: (taskId: string) => TaskItemRecord | undefined;
    getQueueSummary: () => TaskQueueSummary;
    getQueueLists: () => TaskQueueLists;
}

export const TASK_STORE_KEY = "infinite-canvas:task_store";

export const useTaskStore = create<TaskStoreState>()(
    persist(
        (set, get) => ({
            hydrated: false,
            activeTasks: {},
            nodeTaskMap: {},
            taskRecords: {},

    setTaskSnapshot: (taskId, snapshot, nodeId) =>
        set((state) => {
            const isSettled = isTerminalPhase(snapshot.phase);
            const nextActive = { ...state.activeTasks };
            if (isSettled) {
                delete nextActive[taskId];
            } else {
                nextActive[taskId] = snapshot;
            }
            const nextMap = nodeId ? { ...state.nodeTaskMap, [nodeId]: taskId } : state.nodeTaskMap;

            const existingRecord = state.taskRecords[taskId];
            const nextRecord: TaskItemRecord = existingRecord
                ? {
                      ...existingRecord,
                      snapshot,
                      settledAt: isSettled ? (existingRecord.settledAt || Date.now()) : undefined,
                  }
                : {
                      taskId,
                      nodeId: nodeId || state.nodeTaskMap[taskId] || "",
                      createdAt: Date.now(),
                      settledAt: isSettled ? Date.now() : undefined,
                      snapshot,
                  };

            return {
                activeTasks: nextActive,
                nodeTaskMap: nextMap,
                taskRecords: { ...state.taskRecords, [taskId]: nextRecord },
            };
        }),

    recordTask: (record) =>
        set((state) => {
            const initialSnapshot: TaskSnapshot = record.snapshot || {
                jobId: record.taskId,
                phase: "pending",
                queuePosition: 1,
            };
            const item: TaskItemRecord = {
                ...record,
                snapshot: initialSnapshot,
                createdAt: record.createdAt || Date.now(),
            };
            return {
                activeTasks: { ...state.activeTasks, [record.taskId]: initialSnapshot },
                nodeTaskMap: record.nodeId ? { ...state.nodeTaskMap, [record.nodeId]: record.taskId } : state.nodeTaskMap,
                taskRecords: { ...state.taskRecords, [record.taskId]: item },
            };
        }),

    updateTaskRecord: (taskId, patch) =>
        set((state) => {
            const existing = state.taskRecords[taskId];
            if (!existing) return state;
            const updated: TaskItemRecord = { ...existing, ...patch };
            return {
                taskRecords: { ...state.taskRecords, [taskId]: updated },
                ...(patch.snapshot ? { activeTasks: { ...state.activeTasks, [taskId]: patch.snapshot } } : {}),
            };
        }),

    removeTask: (taskId) =>
        set((state) => {
            const nextTasks = { ...state.activeTasks };
            delete nextTasks[taskId];
            const nextMap = { ...state.nodeTaskMap };
            for (const [nodeId, id] of Object.entries(nextMap)) {
                if (id === taskId) delete nextMap[nodeId];
            }
            const nextRecords = { ...state.taskRecords };
            delete nextRecords[taskId];
            return { activeTasks: nextTasks, nodeTaskMap: nextMap, taskRecords: nextRecords };
        }),

    clearNodeTask: (nodeId) =>
        set((state) => {
            const nextMap = { ...state.nodeTaskMap };
            delete nextMap[nodeId];
            return { nodeTaskMap: nextMap };
        }),

    clearCompletedTasks: () =>
        set((state) => {
            const nextRecords: Record<string, TaskItemRecord> = {};
            const nextActive: Record<string, TaskSnapshot> = {};
            for (const [id, rec] of Object.entries(state.taskRecords)) {
                const phase = rec.snapshot?.phase;
                if (phase === "pending" || phase === "running") {
                    nextRecords[id] = rec;
                    if (state.activeTasks[id]) {
                        nextActive[id] = state.activeTasks[id];
                    }
                }
            }
            return { taskRecords: nextRecords, activeTasks: nextActive };
        }),

    clearAllTasks: () =>
        set(() => ({
            activeTasks: {},
            nodeTaskMap: {},
            taskRecords: {},
        })),

    getTaskSnapshot: (taskId) => get().activeTasks[taskId] || get().taskRecords[taskId]?.snapshot,

    getTaskByNodeId: (nodeId) => {
        const taskId = get().nodeTaskMap[nodeId];
        return taskId ? get().getTaskSnapshot(taskId) : undefined;
    },

    getTaskRecord: (taskId) => get().taskRecords[taskId],

    getQueueSummary: () => computeQueueSummary(get().taskRecords),

    getQueueLists: () => computeQueueLists(get().taskRecords),
        }),
        {
            name: TASK_STORE_KEY,
            storage: createJSONStorage(() => localForageStorage),
            partialize: (state) => ({
                activeTasks: state.activeTasks,
                nodeTaskMap: state.nodeTaskMap,
                taskRecords: state.taskRecords,
            }),
            onRehydrateStorage: () => () => {
                useTaskStore.setState({ hydrated: true });
            },
        },
    ),
);

export function useTaskStatus(nodeId: string): TaskSnapshot | undefined {
    return useTaskStore((state) => {
        const taskId = state.nodeTaskMap[nodeId];
        return taskId ? state.activeTasks[taskId] : undefined;
    });
}

export function useTaskQueueSummary(): TaskQueueSummary {
    return useTaskStore((state) => computeQueueSummary(state.taskRecords));
}

export function useTaskQueueList(): TaskQueueLists {
    return useTaskStore((state) => computeQueueLists(state.taskRecords));
}
