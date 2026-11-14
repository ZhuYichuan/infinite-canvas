import { create } from "zustand";
import type { TaskSnapshot } from "@/services/api/task/types";

export interface TaskStoreState {
    activeTasks: Record<string, TaskSnapshot>;
    nodeTaskMap: Record<string, string>;
    setTaskSnapshot: (taskId: string, snapshot: TaskSnapshot, nodeId?: string) => void;
    removeTask: (taskId: string) => void;
    clearNodeTask: (nodeId: string) => void;
    getTaskSnapshot: (taskId: string) => TaskSnapshot | undefined;
    getTaskByNodeId: (nodeId: string) => TaskSnapshot | undefined;
}

export const useTaskStore = create<TaskStoreState>((set, get) => ({
    activeTasks: {},
    nodeTaskMap: {},
    setTaskSnapshot: (taskId, snapshot, nodeId) =>
        set((state) => ({
            activeTasks: { ...state.activeTasks, [taskId]: snapshot },
            nodeTaskMap: nodeId ? { ...state.nodeTaskMap, [nodeId]: taskId } : state.nodeTaskMap,
        })),
    removeTask: (taskId) =>
        set((state) => {
            const nextTasks = { ...state.activeTasks };
            delete nextTasks[taskId];
            const nextMap = { ...state.nodeTaskMap };
            for (const [nodeId, id] of Object.entries(nextMap)) {
                if (id === taskId) delete nextMap[nodeId];
            }
            return { activeTasks: nextTasks, nodeTaskMap: nextMap };
        }),
    clearNodeTask: (nodeId) =>
        set((state) => {
            const nextMap = { ...state.nodeTaskMap };
            delete nextMap[nodeId];
            return { nodeTaskMap: nextMap };
        }),
    getTaskSnapshot: (taskId) => get().activeTasks[taskId],
    getTaskByNodeId: (nodeId) => {
        const taskId = get().nodeTaskMap[nodeId];
        return taskId ? get().activeTasks[taskId] : undefined;
    },
}));

export function useTaskStatus(nodeId: string): TaskSnapshot | undefined {
    return useTaskStore((state) => {
        const taskId = state.nodeTaskMap[nodeId];
        return taskId ? state.activeTasks[taskId] : undefined;
    });
}
