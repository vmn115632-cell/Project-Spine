import type { ProjectSpineBlueprintV01, ProjectBlueprintNodeV01 } from '../../src/models/blueprint'

export const rehearsalTask = 'Run the workshop rehearsal'

const phases = [
  'Scope', 'Venue', 'Materials', 'Registration', 'Accessibility',
  'Facilitation', 'Rehearsal', 'Delivery', 'Follow-up'
]

function workshopTask(stage: string, number: number, current: boolean): ProjectBlueprintNodeV01 {
  return {
    id: `${stage}-task-${number}`,
    title: current ? rehearsalTask : `Prepare ${stage.toLowerCase()} item ${number}`,
    type: 'task',
    goal: 'Prepare the workshop using the synthetic checklist',
    status: current ? 'doing' : 'todo',
    tasks: [{ title: 'Confirm the workshop materials' }],
    children: []
  }
}

export const largeWorkshopBlueprint: ProjectSpineBlueprintV01 = {
  schemaVersion: '0.1',
  project: { name: 'Community workshop test fixture' },
  nodes: phases.map((stage, index) => {
    const key = stage.toLowerCase()
    const items = Array.from({ length: 8 }, (_, item) => workshopTask(key, item + 1, index === 6 && item === 0))
    const children: ProjectBlueprintNodeV01[] = index < 7
      ? [{ id: `${key}-checklist`, type: 'module', title: `${stage} checklist`, children: items }]
      : items
    return {
      id: key,
      title: stage,
      type: 'phase',
      children: [{ id: `${key}-plan`, type: 'module', title: `${stage} plan`, children }]
    }
  })
}
