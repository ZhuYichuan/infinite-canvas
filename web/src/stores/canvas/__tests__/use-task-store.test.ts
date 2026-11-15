import { describe, expect, it, beforeEach } from "vitest";
import {
    useTaskStore,
    useTaskQueueSummary,
    useTaskQueueList,
    TASK_STORE_KEY,
    type TaskItemRecord,
} from "../use-task-store";
import type { TaskSnapshot } from "@/services/api/task/types";

describe("useTaskStore", () => {
    beforeEach(() => {
        useTaskStore.setState({ activeTasks: {}, nodeTaskMap: {}, taskRecords: {} });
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

    describe("TaskItemRecord & Queue Hooks", () => {
        it("records task item with metadata and updates snapshot on progress", () => {
            useTaskStore.getState().recordTask({
                taskId: "job-item-1",
                nodeId: "node-img-1",
                nodeTitle: "image-01",
                nodeType: "image",
                modelName: "Z-Image-Turbo",
                promptDigest: "Cyberpunk cityscape with neon lights",
                createdAt: 1000,
            });

            const initialRec = useTaskStore.getState().getTaskRecord("job-item-1");
            expect(initialRec).toBeDefined();
            expect(initialRec?.nodeTitle).toBe("image-01");
            expect(initialRec?.snapshot.phase).toBe("pending");

            // Update snapshot
            useTaskStore.getState().setTaskSnapshot("job-item-1", {
                jobId: "job-item-1",
                phase: "running",
                progressPct: 50,
            });

            const updatedRec = useTaskStore.getState().getTaskRecord("job-item-1");
            expect(updatedRec?.snapshot.phase).toBe("running");
            expect(updatedRec?.snapshot.progressPct).toBe(50);
            expect(updatedRec?.settledAt).toBeUndefined();

            // Settle task
            useTaskStore.getState().setTaskSnapshot("job-item-1", {
                jobId: "job-item-1",
                phase: "success",
                artifacts: [{ type: "image", url: "http://example.com/out.png" }],
            });

            const settledRec = useTaskStore.getState().getTaskRecord("job-item-1");
            expect(settledRec?.snapshot.phase).toBe("success");
            expect(settledRec?.settledAt).toBeGreaterThan(0);
        });

        it("computes task queue summary correctly", () => {
            useTaskStore.getState().recordTask({
                taskId: "job-pending",
                nodeId: "node-1",
                createdAt: 1000,
                snapshot: { jobId: "job-pending", phase: "pending", queuePosition: 2 },
            });
            useTaskStore.getState().recordTask({
                taskId: "job-running",
                nodeId: "node-2",
                createdAt: 2000,
                snapshot: { jobId: "job-running", phase: "running", progressPct: 30 },
            });
            useTaskStore.getState().recordTask({
                taskId: "job-error",
                nodeId: "node-3",
                createdAt: 3000,
                snapshot: { jobId: "job-error", phase: "error", error: "OOM" },
            });
            useTaskStore.getState().recordTask({
                taskId: "job-success",
                nodeId: "node-4",
                createdAt: 4000,
                snapshot: { jobId: "job-success", phase: "success" },
            });

            const summary = useTaskStore.getState().getQueueSummary();
            expect(summary.totalCount).toBe(4);
            expect(summary.pendingCount).toBe(1);
            expect(summary.runningCount).toBe(1);
            expect(summary.activeCount).toBe(2);
            expect(summary.errorCount).toBe(1);
            expect(summary.hasError).toBe(true);
        });

        it("partitions active and completed tasks in useTaskQueueList and clears completed", () => {
            useTaskStore.getState().recordTask({
                taskId: "job-active-1",
                nodeId: "node-1",
                createdAt: 1000,
                snapshot: { jobId: "job-active-1", phase: "running" },
            });
            useTaskStore.getState().recordTask({
                taskId: "job-completed-1",
                nodeId: "node-2",
                createdAt: 2000,
                settledAt: 2500,
                snapshot: { jobId: "job-completed-1", phase: "success" },
            });
            useTaskStore.getState().recordTask({
                taskId: "job-cancelled-1",
                nodeId: "node-3",
                createdAt: 3000,
                settledAt: 3500,
                snapshot: { jobId: "job-cancelled-1", phase: "cancelled" },
            });

            const { activeList, completedList } = useTaskStore.getState().getQueueLists();
            expect(activeList).toHaveLength(1);
            expect(activeList[0].taskId).toBe("job-active-1");
            expect(completedList).toHaveLength(2);

            // Clear completed
            useTaskStore.getState().clearCompletedTasks();

            const postClear = useTaskStore.getState().getQueueLists();
            expect(postClear.activeList).toHaveLength(1);
            expect(postClear.completedList).toHaveLength(0);
        });

        it("exports TASK_STORE_KEY and initial hydrated status", () => {
            expect(TASK_STORE_KEY).toBe("infinite-canvas:task_store");
            expect(typeof useTaskStore.getState().hydrated).toBe("boolean");
        });
    });
});
