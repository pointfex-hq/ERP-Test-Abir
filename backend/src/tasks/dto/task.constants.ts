import { BadRequestException } from '@nestjs/common';

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = [
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'COMPLETED',
  'BLOCKED',
  'CANCELLED',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_ATTACHMENT_TYPES = [
  'DOCUMENT',
  'DESIGN',
  'CODE',
  'SPREADSHEET',
  'LINK',
  'OTHER',
] as const;
export type TaskAttachmentType = (typeof TASK_ATTACHMENT_TYPES)[number];

export const TASK_REVIEW_DECISIONS = ['APPROVE', 'REJECT'] as const;
export type TaskReviewDecision = (typeof TASK_REVIEW_DECISIONS)[number];

export const DELEGATABLE_TASK_PERMISSIONS = [
  'tasks.delegate',
  'tasks.manage_team_tasks',
] as const;
export type DelegatableTaskPermissionSlug =
  (typeof DELEGATABLE_TASK_PERMISSIONS)[number];

/**
 * Valid direct status transitions via PATCH /tasks/:id/status.
 * Note:
 * - IN_PROGRESS -> IN_REVIEW may be done via submit-review or status endpoint (if permitted).
 * - IN_REVIEW -> COMPLETED / IN_PROGRESS is restricted to the review workflow
 *   (POST /tasks/:id/review), ensuring developers cannot self-approve.
 */
export const ALLOWED_DIRECT_STATUS_TRANSITIONS: Record<
  TaskStatus,
  readonly TaskStatus[]
> = {
  TODO: ['IN_PROGRESS', 'BLOCKED', 'CANCELLED'],
  IN_PROGRESS: ['TODO', 'IN_REVIEW', 'BLOCKED', 'CANCELLED'],
  IN_REVIEW: ['CANCELLED'],
  BLOCKED: ['TODO', 'IN_PROGRESS', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function assertValidTaskHttpUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new BadRequestException('Please provide a valid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException(
      'Attachment URL must use http:// or https:// protocol',
    );
  }
}
