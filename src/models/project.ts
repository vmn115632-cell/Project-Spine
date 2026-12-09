import type { ProjectAggregateDTO } from './node'

export const PROJECT_LIST_CHANNEL = 'project:list-summaries'
export const PROJECT_CREATE_CHANNEL = 'project:create'
export const PROJECT_UPDATE_CHANNEL = 'project:update'
export const PROJECT_DELETE_CHANNEL = 'project:delete'

export type ProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED'

export interface Project {
  id: string
  name: string
  goal: string | null
  status: ProjectStatus
  isStarred: boolean
  revision: number
  archivedFromStatus: Exclude<ProjectStatus, 'ARCHIVED'> | null
  createdAt: number
  updatedAt: number
  lastCompletedAt: number | null
  lastArchivedAt: number | null
}

export interface ProjectNodeSummary {
  id: string
  name: string
}

export interface ProjectSummaryDTO extends Project {
  nodeCount: number
  progressPercent: number
  currentNode: ProjectNodeSummary | null
  nextNode: ProjectNodeSummary | null
  blockedCount: number
}

export interface CreateProjectInput {
  name: string
  goal: string
}

export interface UpdateProjectInput {
  projectId: string
  expectedRevision: number
  name: string
  goal: string
}

export interface UpdateProjectResult {
  summary: ProjectSummaryDTO
  aggregate: ProjectAggregateDTO
}

export interface DeleteProjectInput {
  projectId: string
  expectedName: string
  confirmed: boolean
}

export interface DeleteProjectResult {
  deletedProjectId: string
  deletedNodeCount: number
  projects: ProjectSummaryDTO[]
}

export interface ProjectHubBridge {
  listProjectSummaries: () => Promise<ProjectSummaryDTO[]>
  createProject: (input: CreateProjectInput) => Promise<ProjectSummaryDTO>
  updateProject: (input: UpdateProjectInput) => Promise<UpdateProjectResult>
  deleteProject: (input: DeleteProjectInput) => Promise<DeleteProjectResult>
}
