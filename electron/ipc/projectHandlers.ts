import { ipcMain, type WebContents } from 'electron'

import {
  PROJECT_BLUEPRINT_IMPORT_CHANNEL,
  type ImportProjectBlueprintInput
} from '../../src/models/blueprint'

import {
  PROJECT_CREATE_CHANNEL,
  PROJECT_DELETE_CHANNEL,
  PROJECT_LIST_CHANNEL,
  PROJECT_UPDATE_CHANNEL,
  type CreateProjectInput,
  type DeleteProjectInput,
  type DeleteProjectResult,
  type ProjectSummaryDTO,
  type UpdateProjectInput,
  type UpdateProjectResult
} from '../../src/models/project'
import type { ProjectAggregateDTO } from '../../src/models/node'
import type { ProjectService } from '../application/projectService'

type AuthorizedSender = () => WebContents | null

function assertAuthorizedSender(sender: WebContents, getAuthorizedSender: AuthorizedSender): void {
  if (sender !== getAuthorizedSender()) {
    throw new Error('Unauthorized IPC sender')
  }
}

export function registerProjectHandlers(
  service: ProjectService,
  getAuthorizedSender: AuthorizedSender,
  onDeleted: (result: DeleteProjectResult) => void = () => undefined,
  onUpdated: (aggregate: ProjectAggregateDTO) => void = () => undefined
): void {
  ipcMain.handle(PROJECT_LIST_CHANNEL, async (event): Promise<ProjectSummaryDTO[]> => {
    assertAuthorizedSender(event.sender, getAuthorizedSender)
    return service.listSummaries()
  })

  ipcMain.handle(
    PROJECT_CREATE_CHANNEL,
    async (event, input: CreateProjectInput): Promise<ProjectSummaryDTO> => {
      assertAuthorizedSender(event.sender, getAuthorizedSender)
      return service.create(input)
    }
  )

  ipcMain.handle(
    PROJECT_UPDATE_CHANNEL,
    async (event, input: UpdateProjectInput): Promise<UpdateProjectResult> => {
      assertAuthorizedSender(event.sender, getAuthorizedSender)
      const result = await service.update(input)
      onUpdated(result.aggregate)
      return result
    }
  )

  ipcMain.handle(
    PROJECT_BLUEPRINT_IMPORT_CHANNEL,
    async (event, input: ImportProjectBlueprintInput): Promise<ProjectSummaryDTO> => {
      assertAuthorizedSender(event.sender, getAuthorizedSender)
      return service.importBlueprint(input)
    }
  )

  ipcMain.handle(
    PROJECT_DELETE_CHANNEL,
    async (event, input: DeleteProjectInput): Promise<DeleteProjectResult> => {
      assertAuthorizedSender(event.sender, getAuthorizedSender)
      const result = await service.delete(input)
      onDeleted(result)
      return result
    }
  )
}
