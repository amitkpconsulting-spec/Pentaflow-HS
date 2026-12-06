### Responsive Adaptation Enhancements Made:

1.  **Screen Adaptation Engine:**
    
    -   **Monitor / Ultrawide (1440px – 2560px):** Layout expands gracefully up to `max-w-[1920px]` with 4-column metric grids, 6-column color token swatches, and expanded side-by-side telemetry canvas.
    -   **Tablet (Landscape/Portrait ~768px – 1024px):** Layout switches to 2-column metrics, a segmented header pill (`TS`, `BH`, `HY`), and responsive canvas scaling.
    -   **Mobile Smartphone (<480px):** Includes a slide-over drawer with backdrop blur, a sticky bottom glass bar for switching between **Technoscope**, **Bharat**, and **Hybrid**, and full-screen bottom-sheet modals.
2.  **Touch-First UX (Min 44px):**
    
    -   Every interactive control (theme buttons, timeframe pills, token filters, copy targets, and modal dismissals) implements `min-height: 44px` and `min-width: 44px`.
    -   Token tabs feature a horizontally scrollable container with hidden scrollbars for single-swipe navigation on phones.
3.  **High-DPI Retina Canvas Engine:**
    
    -   Canvas scales by `window.devicePixelRatio` so charts stay sharp on OLED and Retina mobile screens without blurring.
    -   Automatic debounced window resize observer ensures redrawing occurs during device orientation changes.
4.  **Live Device Detection Beacon:**
    
    -   Center header badge detects and displays your live viewport bracket (e.g. `Ultrawide 4K / Monitor`, `Desktop Monitor`, `Tablet`, `Mobile Smartphone`) and exact pixel dimensions in real time.