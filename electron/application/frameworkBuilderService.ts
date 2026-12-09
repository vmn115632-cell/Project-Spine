import type { ProjectAggregateDTO } from '../../src/models/node'
import { toProjectAggregate } from '../domain/projectAggregate'
import type { ProjectRepository } from '../storage/projectRepository'

export class FrameworkBuilderService {
  constructor(private readonly repository: ProjectRepository) {}

  async getProjectAggregate(projectId: string): Promise<ProjectAggregateDTO> {
    if (typeof projectId !== 'string' || projectId.trim().length === 0) {
      throw new Error('项目标识无效。')
    }

    const project = await this.repository.findById(projectId)
    if (!project) {
      throw new Error('项目不存在或已被删除。')
    }

    const nodes = await this.repository.listNodes(projectId)
    return toProjectAggregate(project, nodes)
  }
}
