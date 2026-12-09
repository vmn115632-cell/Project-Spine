import type {
  CreateNodeInput,
  DeleteNodeInput,
  MoveNodeInput,
  NodeCommandResult,
  ProjectAggregateDTO,
  SetCurrentNodeInput,
  UpdateNodeInput
} from '../models/node'
import type { MainNodeNavigationRequest } from '../models/miniWindow'

export const frameworkBuilderClient = {
  getProjectAggregate(projectId: string): Promise<ProjectAggregateDTO> {
    return window.projectSpine.getProjectAggregate(projectId)
  },

  createNode(input: CreateNodeInput): Promise<NodeCommandResult> {
    return window.projectSpine.createNode(input)
  },

  updateNode(input: UpdateNodeInput): Promise<NodeCommandResult> {
    return window.projectSpine.updateNode(input)
  },

  deleteNode(input: DeleteNodeInput): Promise<NodeCommandResult> {
    return window.projectSpine.deleteNode(input)
  },

  moveNode(input: MoveNodeInput): Promise<NodeCommandResult> {
    return window.projectSpine.moveNode(input)
  },

  setCurrentNode(input: SetCurrentNodeInput): Promise<NodeCommandResult> {
    return window.projectSpine.setCurrentNode(input)
  },

  onProjectAggregateChanged(listener: (aggregate: ProjectAggregateDTO) => void): () => void {
    return window.projectSpine.onProjectAggregateChanged(listener)
  },

  onMainNodeNavigation(listener: (request: MainNodeNavigationRequest) => void): () => void {
    return window.projectSpine.onMainNodeNavigation(listener)
  }
}
