import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { seedPointfexCompanyData } from './pointfex-company-seed';
import { seedPointfexFinanceData } from './pointfex-finance-seed';

const prisma = new PrismaClient();

const INITIAL_ROLES = [
  {
    name: 'CEO',
    description:
      'Chief Executive Officer with full organizational and access control authority.',
    isProtected: true,
  },
  {
    name: 'CTO',
    description:
      'Chief Technology Officer overseeing engineering architecture and technology strategy.',
    isProtected: false,
  },
  {
    name: 'CFO',
    description:
      'Chief Financial Officer overseeing company finances and budgeting.',
    isProtected: false,
  },
  {
    name: 'CHRO',
    description:
      'Chief Human Resources Officer overseeing talent, culture, and people operations.',
    isProtected: false,
  },
  {
    name: 'CPO',
    description:
      'Chief Product Officer overseeing product strategy, UX quality, and roadmap delivery.',
    isProtected: false,
  },
  {
    name: 'Project Manager',
    description:
      'Leads project delivery, timelines, and cross-functional execution.',
    isProtected: false,
  },
  {
    name: 'Assistant Project Manager',
    description:
      'Supports project planning, coordination, and team follow-ups.',
    isProtected: false,
  },
  {
    name: 'Developer',
    description:
      'Software Developer responsible for designing, building, and maintaining software.',
    isProtected: false,
  },
];

interface PermissionSeed {
  name: string;
  slug: string;
  description: string;
}

interface ModuleSeed {
  name: string;
  slug: string;
  description: string;
  permissions: PermissionSeed[];
}

const INITIAL_MODULES: ModuleSeed[] = [
  {
    name: 'People',
    slug: 'people',
    description: 'Manage company members, designations, and account status.',
    permissions: [
      {
        name: 'View People',
        slug: 'people.view',
        description: 'View the company directory and member profiles.',
      },
      {
        name: 'Create People',
        slug: 'people.create',
        description: 'Add new company member accounts.',
      },
      {
        name: 'Edit People',
        slug: 'people.update',
        description: 'Update member profile details.',
      },
      {
        name: 'Delete People',
        slug: 'people.delete',
        description: 'Remove non-protected member accounts.',
      },
      {
        name: 'Change Role',
        slug: 'people.change_role',
        description: 'Reassign organizational designations for members.',
      },
      {
        name: 'Change Status',
        slug: 'people.change_status',
        description: 'Activate, deactivate, or suspend member accounts.',
      },
    ],
  },
  {
    name: 'Roles & Permissions',
    slug: 'roles_permissions',
    description:
      'Manage company designations, role-based access, and individual permission grants.',
    permissions: [
      {
        name: 'View Roles',
        slug: 'roles.view',
        description: 'View company designations and assigned member counts.',
      },
      {
        name: 'Create Roles',
        slug: 'roles.create',
        description: 'Create new organizational designations.',
      },
      {
        name: 'Edit Roles',
        slug: 'roles.update',
        description: 'Update designation names and descriptions.',
      },
      {
        name: 'Delete Roles',
        slug: 'roles.delete',
        description: 'Delete unused non-protected designations.',
      },
      {
        name: 'View Permissions',
        slug: 'permissions.view',
        description:
          'View the module permission catalog and current access assignments.',
      },
      {
        name: 'Manage Role Assignments',
        slug: 'permissions.manage_role_assignments',
        description: 'Assign or revoke permissions for company designations.',
      },
      {
        name: 'Manage Individual Assignments',
        slug: 'permissions.manage_individual_assignments',
        description:
          'Grant or revoke direct permanent or temporary permissions to individual users.',
      },
    ],
  },
  {
    name: 'Audit Logs',
    slug: 'audit_logs',
    description: 'Inspect immutable organizational activity and security history.',
    permissions: [
      {
        name: 'View Audit Logs',
        slug: 'audit_logs.view',
        description: 'Browse and filter company-wide audit log entries.',
      },
      {
        name: 'View Audit Log Details',
        slug: 'audit_logs.view_details',
        description:
          'Inspect detailed metadata, IP/user-agent, and before/after value diffs.',
      },
    ],
  },
  {
    name: 'Teams',
    slug: 'teams',
    description:
      'Create and manage temporary project-based teams, PM assignments, and team memberships.',
    permissions: [
      {
        name: 'View Teams',
        slug: 'teams.view',
        description: 'View the teams directory, summaries, PMs, and membership records.',
      },
      {
        name: 'Create Teams',
        slug: 'teams.create',
        description: 'Create new project-based teams with a PM and initial members.',
      },
      {
        name: 'Edit Teams',
        slug: 'teams.update',
        description: 'Update team name and description details for active teams.',
      },
      {
        name: 'Delete Teams',
        slug: 'teams.delete',
        description: 'Delete unused teams that have no historical project assignments.',
      },
      {
        name: 'Manage Team Members',
        slug: 'teams.manage_members',
        description: 'Add or remove employees in active teams.',
      },
      {
        name: 'Assign Project Manager',
        slug: 'teams.assign_pm',
        description: 'Assign or change the Project Manager for an active team.',
      },
      {
        name: 'Dissolve Teams',
        slug: 'teams.dissolve',
        description: 'Dissolve active teams after project completion while preserving records.',
      },
    ],
  },
  {
    name: 'Projects',
    slug: 'projects',
    description:
      'Manage company projects, team assignments, historical team snapshots, resources, and milestones.',
    permissions: [
      {
        name: 'View Projects',
        slug: 'projects.view',
        description: 'View projects directory, assigned teams, and project details.',
      },
      {
        name: 'Create Projects',
        slug: 'projects.create',
        description: 'Create new software projects and configure timelines and links.',
      },
      {
        name: 'Edit Projects',
        slug: 'projects.update',
        description: 'Edit project name, description, and timelines.',
      },
      {
        name: 'Delete Projects',
        slug: 'projects.delete',
        description: 'Permanently delete active projects that are no longer needed.',
      },
      {
        name: 'Assign Project Team',
        slug: 'projects.assign_team',
        description: 'Assign an active available team to a project and record its historical snapshot.',
      },
      {
        name: 'Archive Projects',
        slug: 'projects.change_status',
        description: 'Archive completed projects (releasing the team) or restore archived projects.',
      },
      {
        name: 'Manage Project Resources',
        slug: 'projects.manage_resources',
        description: 'Add, update, and remove external links and documentation resources on projects.',
      },
      {
        name: 'Manage Project Milestones',
        slug: 'projects.manage_milestones',
        description: 'Create, update, complete, and remove high-level project milestones.',
      },
      {
        name: 'View Project History',
        slug: 'projects.view_history',
        description: 'View preserved historical team snapshots and project audit activity.',
      },
    ],
  },
  {
    name: 'Task Management',
    slug: 'tasks',
    description:
      'Create, assign, delegate, review, and track project and company-wide tasks.',
    permissions: [
      {
        name: 'View Tasks',
        slug: 'tasks.view',
        description: 'Access My Tasks and view authorized task details.',
      },
      {
        name: 'Create Tasks',
        slug: 'tasks.create',
        description: 'Create new project or company tasks.',
      },
      {
        name: 'Assign to PM & Executives',
        slug: 'tasks.assign_to_pm',
        description: 'Assign tasks to Project Managers and executives.',
      },
      {
        name: 'Assign to Team Members',
        slug: 'tasks.assign_to_member',
        description: 'Assign tasks to developers and team members.',
      },
      {
        name: 'Assign General Tasks',
        slug: 'tasks.assign_general',
        description:
          'Create, assign, and reassign general/company-wide tasks (non-project tasks) to eligible team members or roles.',
      },
      {
        name: 'Review General Tasks',
        slug: 'tasks.review_general',
        description:
          'View, review, and approve or return submitted general/company-wide tasks and submit their satisfaction scores.',
      },
      {
        name: 'Delegate Team Tasks',
        slug: 'tasks.delegate',
        description: 'Delegate or reassign tasks within an authorized project scope.',
      },
      {
        name: 'Manage Team Tasks',
        slug: 'tasks.manage_team_tasks',
        description: 'Monitor and coordinate team tasks within authorized projects.',
      },
      {
        name: 'Edit Tasks',
        slug: 'tasks.update',
        description: 'Edit task title, description, priority, and deadlines.',
      },
      {
        name: 'Change Task Status',
        slug: 'tasks.change_status',
        description: 'Update progress status on assigned or managed tasks.',
      },
      {
        name: 'Submit for Review',
        slug: 'tasks.submit_review',
        description: 'Submit completed in-progress work for review.',
      },
      {
        name: 'Review Submitted Work',
        slug: 'tasks.review',
        description: 'Approve or reject tasks submitted for review.',
      },
      {
        name: 'Delete Tasks',
        slug: 'tasks.delete',
        description: 'Delete unused TODO tasks that have no history.',
      },
      {
        name: 'View Task History',
        slug: 'tasks.view_history',
        description: 'View task assignment chains and activity logs.',
      },
      {
        name: 'Manage Comments',
        slug: 'tasks.manage_comments',
        description: 'Add and manage comments on accessible tasks.',
      },
      {
        name: 'Manage Attachments',
        slug: 'tasks.manage_attachments',
        description: 'Attach and manage document links on accessible tasks.',
      },
      {
        name: 'View All Company Tasks',
        slug: 'tasks.view_all',
        description: 'Company-wide visibility across all project and general tasks.',
      },
    ],
  },
  {
    name: 'Performance',
    slug: 'performance',
    description:
      'Manage task weights, XP ledger, weekly employee/squad KPIs, task satisfaction evaluations, and disciplinary deductions.',
    permissions: [
      {
        name: 'View Own Performance',
        slug: 'performance.view_own',
        description:
          'View own KPI trends, squad breakdown, lifetime XP, task scorecards, and Central KPI & XP Leaderboard.',
      },
      {
        name: 'View Team Performance',
        slug: 'performance.view_team',
        description: 'View employee KPI and XP performance within assigned projects.',
      },
      {
        name: 'View All Performance',
        slug: 'performance.view_all',
        description: 'Company-wide visibility across all employee and executive performance records.',
      },
      {
        name: 'Submit Task Evaluation',
        slug: 'performance.submit_task_evaluation',
        description:
          'Submit PM task satisfaction scores (100% default, or 40% when adjusted by C-level executives).',
      },
      {
        name: 'Score & Adjust Executive Task KPIs',
        slug: 'performance.approve_task_evaluation',
        description:
          'Score C-level executive tasks (equal 25% share) and optionally adjust developer/PM task satisfaction scores.',
      },
      {
        name: 'CEO Task Score Deduction',
        slug: 'performance.ceo_task_deduction',
        description:
          'Deduct points directly from the overall satisfaction score of completed C-level tasks.',
      },
      {
        name: 'Review Task Weights',
        slug: 'performance.review_task_weights',
        description:
          'Verify provisional task weights proposed for XP calculation in the Weight Review queue (no rejection).',
      },
      {
        name: 'Modify Task Weights',
        slug: 'performance.modify_task_weights',
        description:
          'Modify provisional or verified task weights (automatically posts XP balance adjustments).',
      },
      {
        name: 'Manage Disciplinary Actions',
        slug: 'performance.manage_disciplinary_actions',
        description: 'Issue independent weekly percentage-point KPI deductions with mandatory reasons.',
      },
      {
        name: 'View Performance History',
        slug: 'performance.view_history',
        description: 'Inspect immutable KPI and XP transaction ledgers.',
      },
      {
        name: 'View Performance Analytics',
        slug: 'performance.view_analytics',
        description: 'View company performance comparisons, trends, and XP category charts.',
      },
    ],
  },
  {
    name: 'Finance',
    slug: 'finance',
    description:
      'Virtual BDT company fund, budgets, salaries, KPI bonuses/penalties, payroll, and wallets.',
    permissions: [
      {
        name: 'View Personal Wallet',
        slug: 'finance.view_wallet',
        description: 'View personal virtual BDT wallet balance, earnings, and transaction history.',
      },
      {
        name: 'View Company Fund',
        slug: 'finance.view_company_fund',
        description: 'View central company virtual fund balances and capital requests.',
      },
      {
        name: 'Request Company Capital',
        slug: 'finance.request_capital',
        description: 'Submit initial or additional virtual capital requests to the CEO.',
      },
      {
        name: 'Approve Company Capital',
        slug: 'finance.approve_capital',
        description: 'Approve or reject capital deposit requests and major financial policy changes.',
      },
      {
        name: 'Manage Budgets',
        slug: 'finance.manage_budgets',
        description: 'Create, adjust, and reallocate team and project budgets across rounds.',
      },
      {
        name: 'Request Additional Budget',
        slug: 'finance.request_budget',
        description: 'Submit additional project budget requests to the CFO for assigned teams.',
      },
      {
        name: 'View Team Budget',
        slug: 'finance.view_team_budget',
        description: 'View own team/project budgets, expenses, and financial transaction history.',
      },
      {
        name: 'Distribute Team Payments',
        slug: 'finance.distribute_team_payments',
        description: 'Distribute authorized developer payments from an approved team budget.',
      },
      {
        name: 'Manage Salaries',
        slug: 'finance.manage_salaries',
        description: 'Configure weekly role base salaries and individual salary overrides.',
      },
      {
        name: 'Manage Payroll',
        slug: 'finance.manage_payroll',
        description: 'Prepare, review, approve, and process weekly payroll payouts.',
      },
      {
        name: 'Issue Manual Adjustments',
        slug: 'finance.issue_adjustments',
        description: 'Issue manual virtual bonuses or financial penalties with documented reasons.',
      },
      {
        name: 'Approve Financial Adjustments',
        slug: 'finance.approve_adjustments',
        description: 'Approve or reject pending manual adjustments and C-level salary changes.',
      },
      {
        name: 'Manage Finance Settings',
        slug: 'finance.manage_settings',
        description: 'Configure KPI bonus/penalty rules, caps, payment frequency, and approvals.',
      },
      {
        name: 'View Financial Reports',
        slug: 'finance.view_reports',
        description: 'View company, team, project, and employee financial reports and transaction ledger.',
      },
    ],
  },
];

async function main() {
  // 1. Seed initial roles
  for (const roleData of INITIAL_ROLES) {
    const existingRole = await prisma.role.findUnique({
      where: { name: roleData.name },
    });
    if (!existingRole) {
      await prisma.role.create({ data: roleData });
    } else if (roleData.isProtected && !existingRole.isProtected) {
      await prisma.role.update({
        where: { id: existingRole.id },
        data: { isProtected: true },
      });
    }
  }

  const ceoRole = await prisma.role.findUnique({ where: { name: 'CEO' } });
  if (!ceoRole) {
    throw new Error('Failed to locate seeded CEO role.');
  }

  // 2. Retire obsolete or replaced permissions if present
  await prisma.permission.updateMany({
    where: {
      OR: [
        {
          slug: {
            in: [
              'security.view',
              'security.manage',
              'performance.submit_executive_evaluation',
            ],
          },
        },
        { module: { slug: 'auth' } },
      ],
    },
    data: { isActive: false },
  });

  // 3. Seed initial modules and predefined system permissions
  const allPermissionIds: bigint[] = [];
  for (const modSeed of INITIAL_MODULES) {
    const mod = await prisma.module.upsert({
      where: { slug: modSeed.slug },
      update: {
        name: modSeed.name,
        description: modSeed.description,
      },
      create: {
        name: modSeed.name,
        slug: modSeed.slug,
        description: modSeed.description,
      },
    });

    for (const permSeed of modSeed.permissions) {
      const perm = await prisma.permission.upsert({
        where: { slug: permSeed.slug },
        update: {
          name: permSeed.name,
          description: permSeed.description,
          moduleId: mod.id,
          isActive: true,
        },
        create: {
          moduleId: mod.id,
          name: permSeed.name,
          slug: permSeed.slug,
          description: permSeed.description,
          isActive: true,
        },
      });
      allPermissionIds.push(perm.id);
    }
  }

  // 3. Ensure protected CEO role has all active system permissions
  for (const permissionId of allPermissionIds) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: ceoRole.id,
          permissionId,
        },
      },
      update: {},
      create: {
        roleId: ceoRole.id,
        permissionId,
      },
    });
  }

  // 4. Seed protected initial CEO account
  const ceoName = (process.env.SEED_CEO_NAME || 'Asaduzzaman Noor').trim();
  const ceoEmail = process.env.SEED_CEO_EMAIL?.trim().toLowerCase();
  const ceoPassword = process.env.SEED_CEO_PASSWORD;

  if (!ceoEmail || !ceoPassword) {
    throw new Error(
      'SEED_CEO_EMAIL and SEED_CEO_PASSWORD must be provided in environment variables to seed the initial CEO account.',
    );
  }

  const existingCeo = await prisma.user.findUnique({ where: { email: ceoEmail } });
  if (!existingCeo) {
    const hashedPassword = await bcrypt.hash(ceoPassword, 12);
    await prisma.user.create({
      data: {
        fullName: ceoName,
        email: ceoEmail,
        password: hashedPassword,
        roleId: ceoRole.id,
        status: 'ACTIVE',
        isProtected: true,
      },
    });
    console.log(`Seeded protected CEO account: ${ceoName} (${ceoEmail})`);
  } else if (!existingCeo.isProtected) {
    const hashedPassword = await bcrypt.hash(ceoPassword, 12);
    await prisma.user.update({
      where: { id: existingCeo.id },
      data: {
        fullName: ceoName,
        password: hashedPassword,
        roleId: ceoRole.id,
        status: 'ACTIVE',
        isProtected: true,
      },
    });
    console.log(`Protected CEO account synced (${ceoEmail}).`);
  } else {
    console.log(`Protected CEO account already present (${ceoEmail}).`);
  }

  console.log(
    `Seeded ${INITIAL_MODULES.length} modules and ${allPermissionIds.length} permissions.`,
  );

  // 5. Grant baseline permissions for non-CEO roles (including full PM powers on C-level roles)
  const permissionBySlug = new Map(
    (await prisma.permission.findMany({ select: { id: true, slug: true } })).map(
      (p) => [p.slug, p.id],
    ),
  );
  const pmCapabilitySlugs = [
    'people.view',
    'teams.view',
    'teams.update',
    'teams.manage_members',
    'projects.view',
    'projects.update',
    'projects.change_status',
    'projects.manage_resources',
    'projects.manage_milestones',
    'projects.view_history',
    'tasks.view',
    'tasks.create',
    'tasks.assign_to_member',
    'tasks.assign_general',
    'tasks.review_general',
    'tasks.delegate',
    'tasks.manage_team_tasks',
    'tasks.update',
    'tasks.change_status',
    'tasks.submit_review',
    'tasks.review',
    'tasks.delete',
    'tasks.view_history',
    'tasks.manage_comments',
    'tasks.manage_attachments',
    'performance.view_own',
    'performance.view_team',
    'performance.submit_task_evaluation',
    'performance.view_history',
    'finance.view_wallet',
  ];
  const pmFinanceSlugs = [
    'finance.view_wallet',
    'finance.view_team_budget',
    'finance.request_budget',
    'finance.distribute_team_payments',
    'finance.manage_payroll',
  ];
  const executiveCommonSlugs = Array.from(
    new Set([
      ...pmCapabilitySlugs,
      'tasks.view_all',
      'tasks.assign_to_pm',
      'performance.view_all',
      'performance.approve_task_evaluation',
      'performance.view_analytics',
      'finance.view_wallet',
    ]),
  );
  const cfoSlugs = Array.from(
    new Set([
      ...executiveCommonSlugs,
      ...pmFinanceSlugs,
      'finance.view_company_fund',
      'finance.request_capital',
      'finance.manage_budgets',
      'finance.manage_salaries',
      'finance.issue_adjustments',
      'finance.approve_adjustments',
      'finance.manage_settings',
      'finance.view_reports',
    ]),
  );
  const roleDefaults: Array<{ roleName: string; slugs: string[] }> = [
    { roleName: 'CTO', slugs: executiveCommonSlugs },
    { roleName: 'CFO', slugs: cfoSlugs },
    {
      roleName: 'CHRO',
      slugs: Array.from(
        new Set([
          ...executiveCommonSlugs,
          'performance.review_task_weights',
          'performance.modify_task_weights',
          'performance.manage_disciplinary_actions',
        ]),
      ),
    },
    { roleName: 'CPO', slugs: executiveCommonSlugs },
    {
      roleName: 'Project Manager',
      slugs: Array.from(new Set([...pmCapabilitySlugs, ...pmFinanceSlugs])),
    },
    {
      roleName: 'Assistant Project Manager',
      slugs: [
        'teams.view',
        'projects.view',
        'tasks.view',
        'tasks.create',
        'tasks.assign_to_member',
        'tasks.manage_team_tasks',
        'tasks.update',
        'tasks.change_status',
        'tasks.submit_review',
        'tasks.review',
        'tasks.view_history',
        'tasks.manage_comments',
        'tasks.manage_attachments',
        'performance.view_own',
        'performance.view_team',
        'performance.submit_task_evaluation',
        'performance.view_history',
        'finance.view_wallet',
        'finance.view_team_budget',
        'finance.request_budget',
        'finance.manage_payroll',
      ],
    },
    {
      roleName: 'Developer',
      slugs: [
        'teams.view',
        'projects.view',
        'projects.view_history',
        'tasks.view',
        'tasks.change_status',
        'tasks.submit_review',
        'tasks.view_history',
        'tasks.manage_comments',
        'tasks.manage_attachments',
        'performance.view_own',
        'performance.view_history',
        'finance.view_wallet',
      ],
    },
  ];

  // Ensure CTO, CHRO, CPO, Developer strictly hold only finance.view_wallet unless explicitly granted via RBAC UI
  await prisma.rolePermission.deleteMany({
    where: {
      role: { name: { in: ['CTO', 'CHRO', 'CPO', 'Developer'] } },
      permission: {
        slug: {
          startsWith: 'finance.',
          not: 'finance.view_wallet',
        },
      },
    },
  });

  for (const def of roleDefaults) {
    const role = await prisma.role.findUnique({ where: { name: def.roleName } });
    if (!role) continue;
    for (const slug of def.slugs) {
      const permId = permissionBySlug.get(slug);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: permId },
        },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // 6. Seed actual Pointfex company users, teams, projects, tasks & performance metrics
  await seedPointfexCompanyData(prisma, ceoEmail);

  // 7. Ensure singleton Finance setup, role baseline compensation, and employee wallets exist
  const existingFund = await prisma.companyFund.findFirst();
  if (!existingFund) {
    await prisma.companyFund.create({ data: {} });
  }
  const existingFinSettings = await prisma.financeSettings.findFirst();
  if (!existingFinSettings) {
    await prisma.financeSettings.create({ data: {} });
  }
  const roleSalaries: Record<string, number> = {
    CEO: 6000,
    CTO: 5000,
    CFO: 5000,
    CHRO: 5000,
    CPO: 5000,
    'Project Manager': 3500,
    'Assistant Project Manager': 3000,
    Developer: 2500,
  };
  for (const [roleName, salary] of Object.entries(roleSalaries)) {
    const r = await prisma.role.findUnique({ where: { name: roleName } });
    if (!r) continue;
    const existingRule = await prisma.roleCompensationRule.findUnique({
      where: { roleId: r.id },
    });
    if (!existingRule) {
      await prisma.roleCompensationRule.create({
        data: { roleId: r.id, weeklyBaseSalary: salary },
      });
    }
  }
  const allUsers = await prisma.user.findMany({ select: { id: true } });
  for (const u of allUsers) {
    await prisma.employeeWallet.upsert({
      where: { userId: u.id },
      update: {},
      create: { userId: u.id },
    });
  }

  // 8. Seed initial realistic Finance test records (capital request, project budgets, payrolls)
  await seedPointfexFinanceData(prisma, ceoEmail);
}

main()
  .catch((error) => {
    console.error('Database seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
