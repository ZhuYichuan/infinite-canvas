import type { ModelChannel } from "@/types/config";
import type { WorkflowModelProfile } from "@/services/api/models";
import type { ModelAvailability } from "@/services/api/models/constraint-engine";
import { Server, CheckCircle2, AlertTriangle, Zap } from "lucide-react";

export interface ModelPickerTooltipContentProps {
    profile: WorkflowModelProfile;
    channel?: ModelChannel;
    availability?: ModelAvailability;
}

export function ModelPickerTooltipContent({
    profile,
    channel,
    availability,
}: ModelPickerTooltipContentProps) {
    const isAvailable = availability ? availability.isAvailable : true;
    const reasons = availability?.reasons || [];

    return (
        <div className="max-w-[300px] p-1 space-y-2 text-xs leading-normal">
            <div className="border-b border-white/15 pb-1.5">
                <div className="font-semibold text-[13px] flex items-center gap-1.5 text-white">
                    <span>{profile.name}</span>
                </div>
                {profile.description && (
                    <div className="text-[11px] text-stone-300 mt-1 leading-relaxed">
                        {profile.description}
                    </div>
                )}
            </div>

            <div className="space-y-1 text-[11px]">
                {channel && (
                    <div className="flex items-center gap-1.5 text-stone-200">
                        <Server className="size-3 text-blue-400 shrink-0" />
                        <span className="truncate">
                            {channel.name || "ComfyUI 主机"}
                            {(channel.comfyuiProxyUrl || channel.baseUrl) ? ` (${(channel.comfyuiProxyUrl || channel.baseUrl).replace(/^https?:\/\//, "").replace(/\/+$/, "")})` : ""}
                        </span>
                    </div>
                )}
                {typeof profile.steps === "number" && (
                    <div className="flex items-center gap-1.5 text-stone-200">
                        <Zap className="size-3 text-amber-400 shrink-0" />
                        <span>采样步数: {profile.steps} 步</span>
                    </div>
                )}
            </div>

            <div className="pt-1 border-t border-white/15 text-[11px]">
                {isAvailable ? (
                    <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 className="size-3.5 shrink-0" />
                        <span>就绪，可随时提交执行</span>
                    </div>
                ) : (
                    <div className="space-y-1 text-amber-300">
                        <div className="flex items-center gap-1 font-medium text-amber-400">
                            <AlertTriangle className="size-3.5 shrink-0" />
                            <span>前置条件未满足：</span>
                        </div>
                        {reasons.map((r, i) => (
                            <div key={i} className="flex items-start gap-1 pl-1 text-[10px] text-amber-200/90">
                                <span>•</span>
                                <span>{r}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
