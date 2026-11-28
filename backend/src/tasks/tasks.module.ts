import { Module } from '@nestjs/common';
import { PerformanceModule } from '../performance/performance.module';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { TaskAuthorizationService } from './services/task-authorization.service';
import { TaskCollaborationService } from './services/task-collaboration.service';

@Module({
  imports: [PerformanceModule],
  controllers: [TasksController],
  providers: [
    TasksService,
    TaskAuthorizationService,
    TaskCollaborationService,
  ],
  exports: [TasksService, TaskAuthorizationService],
})
export class TasksModule {}
