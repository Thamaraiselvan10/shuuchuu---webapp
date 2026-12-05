/* Tiny bridge so Settings can ask the Arrival (mounted in Layout) to preview itself. */
export const PREVIEW_EVENT = 'shuuchuu:arrival-preview';

export const previewArrival = () => {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PREVIEW_EVENT));
};
