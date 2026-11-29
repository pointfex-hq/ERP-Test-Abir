import { Module } from '@nestjs/common';
import { PerformanceModule } from '../performance/performance.module';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ProjectAssignmentService } from './services/project-assignment.service';
import { ProjectSnapshotService } from './services/project-snapshot.service';
import { ProjectResourceService } from './services/project-resource.service';
import { ProjectMilestoneService } from './services/project-milestone.service';

@Module({
  imports: [PerformanceModule],
  controllers: [ProjectsController],
  providers: [
    ProjectsService,
    ProjectAssignmentService,
    ProjectSnapshotService,
    ProjectResourceService,
    ProjectMilestoneService,
  ],
  exports: [ProjectsService, ProjectSnapshotService],
})
export class ProjectsModule {}
