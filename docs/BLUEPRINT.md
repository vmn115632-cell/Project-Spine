# Blueprint JSON

A Blueprint contains `schemaVersion` `"0.1"`, a `project` with a name and optional description, and a `nodes` array. Top-level nodes are phases. Phases and modules can contain modules, tasks and decisions. Tasks and decisions have no child nodes.

Every node has a `title`, `type` and `children` array. An optional `id` is unique within the Blueprint. Goals and notes carry context, while task checklist items (`tasks`), `outputs` and `definitionOfDone` describe the work. A task or decision can carry `todo`, `doing`, `blocked` or `done`. Use at most one `doing` action. A blocked action can carry a reason and a decision can record its result.

Paste the full JSON in the project hub. The import preview reports validation errors and shows the planned structure before it writes to local storage. Start with the [community repair workshop example](../examples/community-workshop.blueprint.json). The validator in [src/models/blueprint.ts](../src/models/blueprint.ts) defines the field rules.
