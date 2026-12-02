import * as fs from 'node:fs';
import * as path from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthorizationModule } from './authorization/authorization.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { PermissionsModule } from './permissions/permissions.module';
import { AuthModule } from './auth/auth.module';
import { InvitationsModule } from './invitations/invitations.module';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { TeamsModule } from './teams/teams.module';
import { ProjectsModule } from './projects/projects.module';
import { TasksModule } from './tasks/tasks.module';
import { PerformanceModule } from './performance/performance.module';
import { FinanceModule } from './finance/finance.module';
import { DashboardModule } from './dashboard/dashboard.module';

const resolvedEnvFile =
  process.env.ENV_FILE ||
  (fs.existsSync(path.resolve(process.cwd(), '.env.local'))
    ? '.env.local'
    : '.env');

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolvedEnvFile,
      validate: validateEnv,
    }),
    PrismaModule,
    AuthorizationModule,
    AuditLogsModule,
    PermissionsModule,
    AuthModule,
    InvitationsModule,
    UsersModule,
    RolesModule,
    TeamsModule,
    ProjectsModule,
    TasksModule,
    PerformanceModule,
    FinanceModule,
    DashboardModule,
  ],
})
export class AppModule {}
