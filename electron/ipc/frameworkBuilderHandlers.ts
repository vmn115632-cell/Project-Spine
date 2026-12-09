import { ipcMain, type WebContents } from 'electron'

import {
  NODE_CREATE_CHANNEL,
  NODE_DELETE_CHANNEL,
  NODE_MOVE_CHANNEL,
  NODE_SET_CURRENT_CHANNEL,
  NODE_UPDATE_CHANNEL,
  PROJECT_AGGREGATE_CHANNEL,
  type CreateNodeInput,
  type DeleteNodeInput,
  type MoveNodeInput,
  type NodeCommandResult,
  type ProjectAggregateDTO,
  type SetCurrentNodeInput,
  type UpdateNodeInput
} from '../../src/models/node'
import type { FrameworkBuilderService } from '../application/frameworkBuilderService'
import type { NodeService } from '../application/nodeService'

type AuthorizedSender = () => WebContents | null

export function registerFrameworkBuilderHandlers(
  service: FrameworkBuilderService,
  nodeService: NodeService,
  getAuthorizedSender: AuthorizedSender,
  publishAggregate: (aggregate: ProjectAggregateDTO) => void = () => undefined
): void {
  const authorize = (sender: WebContents): void => {
    if (sender !== getAuthorizedSender()) {
      throw new Error('Unauthorized IPC sender')
    }
  }

  ipcMain.handle(
    PROJECT_AGGREGATE_CHANNEL,
    async (event, projectId: string): Promise<ProjectAggregateDTO> => {
      authorize(event.sender)
      return service.getProjectAggregate(projectId)
    }
  )

  ipcMain.handle(NODE_CREATE_CHANNEL, async (event, input: CreateNodeInput): Promise<NodeCommandResult> => {
    authorize(event.sender)
    const result = await nodeService.create(input)
    publishAggregate(result.aggregate)
    return result
  })

  ipcMain.handle(NODE_UPDATE_CHANNEL, async (event, input: UpdateNodeInput): Promise<NodeCommandResult> => {
    authorize(event.sender)
    const result = await nodeService.update(input)
    publishAggregate(result.aggregate)
    return result
  })

  ipcMain.handle(NODE_DELETE_CHANNEL, async (event, input: DeleteNodeInput): Promise<NodeCommandResult> => {
    authorize(event.sender)
    const result = await nodeService.delete(input)
    publishAggregate(result.aggregate)
    return result
  })

  ipcMain.handle(NODE_MOVE_CHANNEL, async (event, input: MoveNodeInput): Promise<NodeCommandResult> => {
    authorize(event.sender)
    const result = await nodeService.move(input)
    publishAggregate(result.aggregate)
    return result
  })

  ipcMain.handle(
    NODE_SET_CURRENT_CHANNEL,
    async (event, input: SetCurrentNodeInput): Promise<NodeCommandResult> => {
      authorize(event.sender)
      const result = await nodeService.setCurrent(input)
      publishAggregate(result.aggregate)
      return result
    }
  )
}
