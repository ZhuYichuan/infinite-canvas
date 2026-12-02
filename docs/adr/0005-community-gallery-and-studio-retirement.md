# 0005. Retire Community Studio and Adopt Gallery-Matrix Community Architecture

Date: 2026-12-02
Status: Accepted

## Context

The initial community page only listed built-in ComfyUI workflows alongside a standalone `/community/studio` converter meant to translate arbitrary ComfyUI JSON or PNG metadata into `_meta.title` canvas slots. Expanding the community to cover multi-board visual showcases, standardized ComfyUI workflows, multi-node **Canvas Templates**, **Knowledge Series** on LLMs and general AI, and Q&A discussions requires a unified interface and a clean boundary between UI interactions and future remote persistence.

## Decision

1. **Retire `/community/studio`**: Remove the `/community/studio` route, page, and community links. Community workflow submissions accept ComfyUI JSON that already conforms to the project's `_meta.title` slot standard directly through the post composer. (The underlying `comfyui-adapter` / `comfyui-image-parser` utilities remain untouched where used by core ComfyUI execution.)
2. **Adopt Variant B (Gallery + Multi-Dimension Tag Matrix + Wide Drawer) with Adaptive Reading List**: Use the visual masonry gallery as the primary discovery surface across mixed content, while automatically switching to a scannable list layout when browsing text-heavy **Community Boards** (LLM knowledge and Q&A).
3. **Define a `CommunityRepository` Seam**: Isolate community queries, local in-memory/demonstration mutations, and canvas cloning/workflow installation behind a single repository/service boundary before introducing a remote backend, authentication, or object storage.

## Consequences

- Contributors must annotate workflow JSON slots according to `docs/content/docs/development/comfyui-workflow-standard.zh-CN.mdx` before publishing rather than relying on an interactive web converter.
- Replacing the local demonstration repository with a remote REST/GraphQL backend later requires swapping only the `CommunityRepository` implementation without rewriting gallery, drawer, or composer components.
