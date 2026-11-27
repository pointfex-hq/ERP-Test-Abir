import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuditLogsService,
  PaginatedAuditLogsResponse,
} from './audit-logs.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';
import { AuditLogResponseDto } from './dto/audit-log-response.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../common/enums/permission.enum';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_LOGS_VIEW)
  findAll(@Query() query: QueryAuditLogsDto): Promise<PaginatedAuditLogsResponse> {
    return this.auditLogsService.findAll(query);
  }

  @Get('filters')
  @RequirePermissions(PERMISSIONS.AUDIT_LOGS_VIEW)
  getFilters() {
    return this.auditLogsService.getFilterOptions();
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.AUDIT_LOGS_VIEW_DETAILS)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<AuditLogResponseDto> {
    return this.auditLogsService.findOne(id);
  }
}
