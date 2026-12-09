import type {
  CreateProjectInput,
  DeleteProjectInput,
  DeleteProjectResult,
  ProjectSummaryDTO,
  UpdateProjectInput,
  UpdateProjectResult
} from '../models/project'
import type { ImportProjectBlueprintInput } from '../models/blueprint'

export const projectHubClient = {
  listProjectSummaries(): Promise<ProjectSummaryDTO[]> {
    return window.projectSpine.listProjectSummaries()
  },

  createProject(input: CreateProjectInput): Promise<ProjectSummaryDTO> {
    return window.projectSpine.createProject(input)
  },

  updateProject(input: UpdateProjectInput): Promise<UpdateProjectResult> {
    return window.projectSpine.updateProject(input)
  },

  deleteProject(input: DeleteProjectInput): Promise<DeleteProjectResult> {
    return window.projectSpine.deleteProject(input)
  },

  importProjectBlueprint(input: ImportProjectBlueprintInput): Promise<ProjectSummaryDTO> {
    return window.projectSpine.importProjectBlueprint(input)
  }
}
