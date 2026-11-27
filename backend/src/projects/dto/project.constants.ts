export const PROJECT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_RESOURCE_TYPES = [
  'GITHUB_REPOSITORY',
  'LIVE_DEMO',
  'SRS_DOCUMENT',
  'PROJECT_CHARTER',
  'FIGMA_DESIGN',
  'OTHER',
] as const;
export type ProjectResourceType = (typeof PROJECT_RESOURCE_TYPES)[number];

export const PROJECT_MILESTONE_STATUSES = [
  'PENDING',
  'IN_PROGRESS',
  'COMPLETED',
] as const;
export type ProjectMilestoneStatus = (typeof PROJECT_MILESTONE_STATUSES)[number];

export function assertValidHttpUrl(url: string): string {
  const trimmed = url.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid URL format. Include http:// or https://');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are allowed');
  }
  return trimmed;
}
