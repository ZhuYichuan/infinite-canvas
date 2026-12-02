# Infinite Canvas Domain Model

Canvas-based multimodal generation and node workflow editor.

## Canvas Spatial Layers

**Canvas Task Center**:
The top-bar screen-space control surface and floating popover displaying active and completed generation tasks across the canvas, providing viewport navigation, task cancellation, retry, and error inspection.
_Avoid_: Task Modal, Task Manager Dialog, Job Drawer, Background Task Window

**Task Queue Item**:
The universal domain record inside the task center representing a single task's spatial and temporal context (originating node ID, node title, model profile, prompt digest, progress node/step, elapsed time, status phase, and settled artifacts).
_Avoid_: Queue Row, Job Entity, Task Log Entry

**Node Card**:
The visual, world-space representation of a node on the infinite canvas that scales with viewport zoom (`scale(k)`).
_Avoid_: Node Box, Node Container, Node Body

**Node Inspector Overlay**:
The screen-space interactive surface (prompt composer, generation configuration, reference manager) anchored to an active canvas node at a fixed 1:1 scale.
_Avoid_: Node Dialog, Bottom Bar, Input Box

**Node Hover Toolbar**:
The screen-space quick action bar floating above a hovered or selected node at a fixed 1:1 scale.
_Avoid_: Action Bar, Header Bar

**Node Create Menu**:
The screen-space contextual picker menu triggered by double-clicking the canvas background or extending a connection handle, rendered at a fixed 1:1 scale.
_Avoid_: Node Selector, Add Node Popup, Double Click Menu

## Task Lifecycle & Execution

**TaskDaemon**:
The singleton background daemon module resident at the application root responsible for continuous ComfyUI lifecycle dispatching, background polling, automatic artifact downloading, and IndexedDB persistence, operating independently of the transient canvas viewport lifecycle.
_Avoid_: TaskWorker, BackgroundProcess, DaemonThread

**Ticket and Claim**:
The asynchronous consumption protocol between canvas nodes and TaskEngine. Nodes obtain a lightweight task ticket (`jobId`) upon dispatch without blocking on remote execution, and claim settled local artifacts from storage upon mounting or completion events.
_Avoid_: Poll on mount, fetch result, async wait

**TaskEngine**:
The deep coordinator module managing the full task lifecycle across validation, driver dispatching, status streaming, cancellation, and artifact settlement. Callers submit semantic parameters and subscribe to status without exposing protocol-specific details.
_Avoid_: TaskManager, JobScheduler, DispatchService

**TaskLifecycleDriver**:
The provider-specific adapter at the task lifecycle seam responsible for submitting, querying, polling, and aborting tasks on a specific backend protocol (e.g. ComfyUI, external HTTP, in-memory test driver).
_Avoid_: TaskPoller, JobHandler, BackendService

**TaskSubmissionParams**:
The universal domain value object describing semantic generation inputs (prompt, dimensions, seed, duration, multi-modal references, custom parameters) independent of transport or backend protocol payload structures.
_Avoid_: SubmitPayload, JobRequest, GenerationParams

**Generation Settlement**:
The outcome of one canvas generation attempt across its result Node Card, its image or text candidates, and its originating configuration. Completed resources remain available when other candidates or a later attempt fail.
_Avoid_: Node finalization, batch completion, generation cleanup

**TaskSnapshot**:
The universal domain value object describing the point-in-time lifecycle status of a task across all backend providers (phase, queue position, progress, error, artifacts).
_Avoid_: JobResult, StatusResponse, TaskPayload

**TaskExecutionError**:
The normalized domain exception representing task failure with standardized categories (`network`, `timeout`, `cancelled`, `lost`, `execution_failed`), decoupling callers from vendor-specific error prototypes.
_Avoid_: ComfyuiError, VendorException, ApiError

**Queue Position**:
A task's 1-based place in the remote pending queue, meaningful only while the task has not started executing.
_Avoid_: Queue index, wait number, remaining count

**Node Progress**:
The step counter of the one node currently executing inside a task — the only progress figure the local backend reports.
_Avoid_: Step progress, sampler progress, inner progress

**Overall Progress**:
A client-side monotonic estimate of how far one task has come, built from finished node count plus the current node's step fraction, and deliberately capped short of completion until the task reaches a terminal phase.
_Avoid_: Real progress, server progress, percentage

**Progress Channel**:
The per-host live event subscription carrying execution events for the tasks one browser tab submitted; an enhancement layer over task polling, never the authority on a task's final state.
_Avoid_: WebSocket connection, progress stream, live feed

## Multimodal Workflow Model DSL

**WorkflowModelProfile**:
The declarative capability profile defining a generation model's parameters, resource references, slot mappings, and hardware constraints, driving node inspectors and execution dispatchers.
_Avoid_: ModelConfig, WorkflowConfig, ModelDefinition

**ModelMentionFormat**:
The declarative prompt mention template specification inside a WorkflowModelProfile (e.g. `<image{index}>` vs `<Picture {index}>`) that governs how `@` resource references compile into model-specific prompt tokens at generation time.
_Avoid_: MentionRegex, PromptTemplate, TagFormatter

**Tool Workflow**:
A specialized, derivative workflow model (`tool: true`) invoked by specific contextual actions (such as inpaint, faceRefine, depthVideo, or maskEdit) rather than serving as a general-purpose standalone generation model.
_Avoid_: SubWorkflow, PluginFlow, HelperModel

**AudioModelPicker**:
The cascading model selector in the Audio Node Inspector Overlay that binds a compute host to a declarative audio model profile (e.g. MiniMax Music 03).
_Avoid_: AudioWorkflowPicker, ChannelWorkflowPicker

## System Preset Assets

**System Preset Asset**:
A platform-provided, read-only reference asset (pose, outfit, hairstyle, or voice sample) distributed over a public CDN or local static assets, usable as a generation reference but never owned or edited by the user.
_Avoid_: Built-in asset, official asset, template library

**Preset Category**:
The mutually exclusive class of a System Preset Asset — `pose`, `costume`, `portrait`, or `voice`. Different categories have different metadata, filters, and asset storage path conventions.
_Avoid_: Preset type, asset kind, gallery tab

**Voice Preset Asset**:
A platform-provided, read-only voice reference asset carrying character vocal timbre, language, age group, and demeanor tags, usable as an acoustic prompt or reference audio in ComfyUI workflow generation.
_Avoid_: Built-in voice, TTS tone, preset sound


**Preset Series**:
A curated grouping inside one Preset Category (e.g. "全身独奏·标准类型", "春", "面部·短发") that the user browses as a unit; every asset belongs to exactly one series.
_Avoid_: Collection, album, set

**Preset Rendition**:
An alternative visual channel of the *same* asset identity — line art vs depth map for poses. Renditions share the id namespace, so switching rendition never changes which asset the user is looking at.
_Avoid_: Pose variant, image type, style variant

**Preset Tier**:
The resolution class requested for a preset image — `thumb` for browsing grids, `mid` for previews, `full` for insertion into a node and submission as a generation reference.
_Avoid_: Image size, quality level

**Sensitive Preset**:
A preset asset whose series is flagged as sensitive (duo interaction, lingerie, swimwear) and therefore hidden from browsing until the user opts in. Carried as data on the series, not as a hardcoded block list.
_Avoid_: NSFW list, blocked series, blacklist

**My Asset**:
A user-owned asset stored in the local asset store, in contrast to a System Preset Asset. Both can be inserted into a node, but only My Assets can be edited or removed.
_Avoid_: User asset, uploaded asset

## Community

**Community Channel**:
The top-level audience track organizing the community (`all`, `visual`, `llm`, `exchange`), grouping related **Community Boards** without duplicating their topic taxonomy.
_Avoid_: Category tab, section group, feed mode

**Community Board**:
A scoped topical space inside one **Community Channel** (such as showcase, workflows, canvas templates, LLM knowledge, cross-modal & plugins, or Q&A & events) with a consistent primary interaction affordance.
_Avoid_: Forum, sub-forum, channel

**Tag Dimension**:
One of six structured classification axes (`format`, `domain`, `stack`, `scene`, `hardware`, `intent`) applied orthogonally to every **Community Post** alongside freeform `#topics`.
_Avoid_: Filter group, tag category, facet list

**Community Post**:
The universal domain entry published on a **Community Board**, spanning visual showcases, standardized ComfyUI workflows, **Canvas Templates**, **Knowledge Series** articles, plugin packs, polls, and Q&A threads.
_Avoid_: Feed item, thread card, article record

**Canvas Template**:
A multi-node, pre-wired infinite canvas project published on a **Community Post** that a user clones into a new local canvas project with one action, triggering automatic dependency notices.
_Avoid_: Project preset, workflow bundle, canvas preset

**Knowledge Series**:
A curated multi-part sequence of long-form AI and LLM articles authored around one theme, distinct from a **Preset Series** of reference assets.
_Avoid_: Preset Series, article album, course playlist

**Showcase Reply**:
A comment on a **Community Post** carrying the responder's own reproduced image or video result and generation parameter summary.
_Avoid_: Homework post, image comment, result attachment

**Workflow Verification**:
A community user's confirmation signal (`verifiedRuns`) recorded on a standardized workflow **Community Post** indicating the workflow executed successfully on local or cloud hardware.
_Avoid_: Run vote, test badge, health check

**Community Repository**:
The persistence and query seam decoupling community UI rendering and local demonstration state from future remote backend APIs, authentication, and object storage.
_Avoid_: Mock store, community API client, feed service
