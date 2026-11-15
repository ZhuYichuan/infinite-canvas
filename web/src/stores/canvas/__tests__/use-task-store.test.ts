import { describe, expect, it, beforeEach } from "vitest";
import { useTaskStore } from "../use-task-store";
import type { TaskSnapshot } from "@/services/api/task/types";

describe("useTaskStore", () => {
    beforeEach(() => {
        useTaskStore.setState({ activeTasks: {}, nodeTaskMap: {} });
    });

    it("sets and gets task snapshot by taskId and nodeId", () => {
        const snapshot: TaskSnapshot = {
            jobId: "task-100",
            phase: "running",
            progressPct: 45,
            progressNode: { classType: "KSampler", step: 9, steps: 20 },
        };

        useTaskStore.getState().setTaskSnapshot("task-100", snapshot, "node-100");

        expect(useTaskStore.getState().getTaskSnapshot("task-100")).toEqual(snapshot);
        expect(useTaskStore.getState().getTaskByNodeId("node-100")).toEqual(snapshot);
    });

    it("removes task snapshot and cleans up nodeTaskMap", () => {
        const snapshot: TaskSnapshot = {
            jobId: "task-200",
            phase: "success",
        };

        useTaskStore.getState().setTaskSnapshot("task-200", snapshot, "node-200");
        expect(useTaskStore.getState().getTaskByNodeId("node-200")).toBeDefined();

        useTaskStore.getState().removeTask("task-200");

        expect(useTaskStore.getState().getTaskSnapshot("task-200")).toBeUndefined();
        expect(useTaskStore.getState().getTaskByNodeId("node-200")).toBeUndefined();
    });

    it("clears node task mapping without removing task snapshot", () => {
        const snapshot: TaskSnapshot = {
            jobId: "task-300",
            phase: "pending",
        };

        useTaskStore.getState().setTaskSnapshot("task-300", snapshot, "node-300");
        useTaskStore.getState().clearNodeTask("node-300");

        expect(useTaskStore.getState().getTaskByNodeId("node-300")).toBeUndefined();
        expect(useTaskStore.getState().getTaskSnapshot("task-300")).toEqual(snapshot);
    });

    it("subscribes to task store updates", () => {
        let notifiedSnapshot: TaskSnapshot | undefined;
        const unsubscribe = useTaskStore.subscribe((state) => {
            const taskId = state.nodeTaskMap["node-sub-1"];
            notifiedSnapshot = taskId ? state.activeTasks[taskId] : undefined;
        });

        useTaskStore.getState().setTaskSnapshot(
            "task-sub-1",
            { jobId: "task-sub-1", phase: "running", progressPct: 60 },
            "node-sub-1",
        );

        expect(notifiedSnapshot).toEqual({
            jobId: "task-sub-1",
            phase: "running",
            progressPct: 60,
        });

        unsubscribe();
    });
});
