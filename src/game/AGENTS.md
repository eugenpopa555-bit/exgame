## Diamond Racing development checks
- The dev-only `window.__game` on `/gaming/diamond-racing` exposes `state`, `input`, `start()`, `ceremony()`, `inspectFinish()`, `pause()`, `resume()`, `restart()`, `setInput(input)` and `sim(seconds, input)`; `[data-scene-ready="true"]` marks the first frame after all GLBs load. Use these hooks instead of waiting for software-WebGL real time.
- Racing rules remain pure TypeScript in `diamond-racing/rules.ts`; all outcomes are demo-only and must not create real diamond delivery without a future authorized payment/supplier flow.
