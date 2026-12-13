/// <reference types="@webgpu/types" />

// Retain the DOM catch-all overload for tools that infer the last signature.
interface HTMLCanvasElement {
  getContext(contextId: string, options?: unknown): RenderingContext | GPUCanvasContext | null
}
