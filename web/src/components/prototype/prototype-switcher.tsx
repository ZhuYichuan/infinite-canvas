import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Layers } from "lucide-react";

export interface PrototypeVariantOption {
    key: string;
    label: string;
}

function isEditableElement(element: Element | null): boolean {
    if (!element) return false;
    const tag = element.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    return element.getAttribute("contenteditable") === "true" || (element instanceof HTMLElement && element.isContentEditable);
}

// DEV-only floating pill to prototype multiple UI variants of the same page via ?variant=<key>.
export function PrototypeSwitcher({
    variants,
    current,
    statusSummary,
}: {
    variants: PrototypeVariantOption[];
    current: string;
    statusSummary?: string;
}) {
    const [searchParams, setSearchParams] = useSearchParams();

    const selectedIndex = Math.max(0, variants.findIndex((variant) => variant.key === current));
    const currentOption = variants[selectedIndex];

    const goTo = (index: number) => {
        if (variants.length === 0) return;
        const target = variants[(index + variants.length) % variants.length];
        const next = new URLSearchParams(searchParams);
        next.set("variant", target.key);
        setSearchParams(next, { replace: true });
    };

    useEffect(() => {
        if (!import.meta.env.DEV) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            if (isEditableElement(document.activeElement) || isEditableElement(event.target as Element | null)) return;
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            const step = event.key === "ArrowLeft" ? -1 : 1;
            const index = Math.max(0, variants.findIndex((variant) => variant.key === current));
            const target = variants[(index + step + variants.length) % variants.length];
            if (!target) return;
            event.preventDefault();
            const next = new URLSearchParams(window.location.search);
            next.set("variant", target.key);
            setSearchParams(next, { replace: true });
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [variants, current, setSearchParams]);

    if (!import.meta.env.DEV || variants.length === 0 || !currentOption) return null;

    return (
        <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-stone-950/90 px-3 py-1.5 text-white shadow-lg backdrop-blur-md dark:border-stone-300 dark:bg-stone-100/95 dark:text-stone-950">
            <button
                type="button"
                onClick={() => goTo(selectedIndex - 1)}
                className="rounded-full p-1 hover:bg-white/15 dark:hover:bg-stone-950/10"
                aria-label="上一个原型变体"
            >
                <ChevronLeft size={16} />
            </button>

            <Layers size={14} className="shrink-0 opacity-70" />
            <span className="text-xs font-medium whitespace-nowrap">
                {currentOption.key} · {currentOption.label}
            </span>

            {statusSummary && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] whitespace-nowrap dark:bg-stone-950/10">
                    {statusSummary}
                </span>
            )}

            <div className="flex items-center gap-1">
                {variants.map((variant, index) => (
                    <button
                        key={variant.key}
                        type="button"
                        onClick={() => goTo(index)}
                        title={variant.label}
                        className={`rounded-full px-2 py-0.5 text-[11px] whitespace-nowrap hover:bg-white/15 dark:hover:bg-stone-950/10 ${
                            variant.key === currentOption.key ? "bg-white/25 font-semibold dark:bg-stone-950/15" : "opacity-60"
                        }`}
                    >
                        {variant.key}
                    </button>
                ))}
            </div>

            <button
                type="button"
                onClick={() => goTo(selectedIndex + 1)}
                className="rounded-full p-1 hover:bg-white/15 dark:hover:bg-stone-950/10"
                aria-label="下一个原型变体"
            >
                <ChevronRight size={16} />
            </button>
        </div>
    );
}
