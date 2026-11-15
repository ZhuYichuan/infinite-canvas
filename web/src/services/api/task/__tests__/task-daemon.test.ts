import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { TaskDaemon } from "../daemon";
import { useTaskStore } from "@/stores/canvas/use-task-store";
import { taskEngine } from "../engine";
import { useConfigStore } from "@/stores/use-config-store";

describe("TaskDaemon", () => {
    let daemon: TaskDaemon;

    beforeEach(() => {
        useTaskStore.setState({ activeTasks: {}, nodeTaskMap: {}, taskRecords: {}, hydrated: true });
        useConfigStore.setState({
            config: {
                ...useConfigStore.getState().config,
                channels: [
                    { id: "c-default", name: "Default", baseUrl: "http://127.0.0.1:8188", apiFormat: "comfyui" },
                ],
                channelId: "c-default",
            },
        });
        daemon = new TaskDaemon();
    });

    afterEach(() => {
        daemon.stop();
        vi.restoreAllMocks();
    });

    it("starts and stops the daemon correctly", () => {
        expect(daemon.isActive()).toBe(false);
        daemon.start();
        expect(daemon.isActive()).toBe(true);
        daemon.stop();
        expect(daemon.isActive()).toBe(false);
    });

    it("sweeps and recovers unsettled tasks on boot", async () => {
        useTaskStore.getState().recordTask({
            taskId: "job-cold-1",
            nodeId: "node-c-1",
            createdAt: 1000,
            snapshot: { jobId: "job-cold-1", phase: "running", progressPct: 30 },
        });

        const resumeSpy = vi.spyOn(taskEngine, "resumeTask").mockResolvedValueOnce({
            jobId: "job-cold-1",
            phase: "success",
            artifacts: [{ type: "image", url: "blob:test", storageKey: "image:123" }],
        });

        await daemon.coldStart();

        expect(resumeSpy).toHaveBeenCalledWith("job-cold-1", "node-c-1", expect.objectContaining({ baseUrl: "http://127.0.0.1:8188" }));
    });

    it("handles lost or failed tasks during recovery without throwing", async () => {
        useTaskStore.getState().recordTask({
            taskId: "job-lost-1",
            nodeId: "node-lost-1",
            createdAt: 1000,
            snapshot: { jobId: "job-lost-1", phase: "pending" },
        });

        vi.spyOn(taskEngine, "resumeTask").mockRejectedValueOnce(new Error("任务在服务端已丢失，请重新发起"));

        await daemon.coldStart();

        const rec = useTaskStore.getState().getTaskRecord("job-lost-1");
        expect(rec?.snapshot.phase).toBe("lost");
        expect(rec?.snapshot.error).toContain("丢失");
    });
});
