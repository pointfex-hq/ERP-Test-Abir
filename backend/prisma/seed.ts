import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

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

  // 2. Retire obsolete Authentication & Security permissions if present
  await prisma.permission.updateMany({
    where: {
      OR: [
        { slug: { in: ['security.view', 'security.manage'] } },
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
  } else {
    if (!existingCeo.isProtected) {
      await prisma.user.update({
        where: { id: existingCeo.id },
        data: { isProtected: true },
      });
    }
    console.log(`Protected CEO account verified (${ceoEmail}).`);
  }

  console.log(
    `Seeded ${INITIAL_MODULES.length} modules and ${allPermissionIds.length} permissions.`,
  );

  // 5. Grant baseline permissions for non-CEO roles only if they have none yet
  const permissionBySlug = new Map(
    (await prisma.permission.findMany({ select: { id: true, slug: true } })).map(
      (p) => [p.slug, p.id],
    ),
  );
  const roleDefaults: Array<{ roleName: string; slugs: string[] }> = [
    {
      roleName: 'Project Manager',
      slugs: [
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
      ],
    },
    {
      roleName: 'Developer',
      slugs: ['teams.view', 'projects.view', 'projects.view_history'],
    },
  ];

  for (const def of roleDefaults) {
    const role = await prisma.role.findUnique({ where: { name: def.roleName } });
    if (!role) continue;
    const existingCount = await prisma.rolePermission.count({
      where: { roleId: role.id },
    });
    const existingProjectCount = await prisma.rolePermission.count({
      where: {
        roleId: role.id,
        permission: { slug: { startsWith: 'projects.' } },
      },
    });
    if (existingCount === 0) {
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
    } else if (existingProjectCount === 0) {
      for (const slug of def.slugs.filter((s) => s.startsWith('projects.'))) {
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
  }

  // 6. Seed modest Bangladesh-relevant demo employees & project teams (idempotent)
  const demoPasswordHash = await bcrypt.hash('Pointfex@123', 10);
  const demoUsersSeed = [
    {
      fullName: 'Tariqul Islam',
      email: 'tariqul@pointfex.com.bd',
      phone: '+880 1711-223344',
      roleName: 'CTO',
    },
    {
      fullName: 'Nusrat Jahan',
      email: 'nusrat@pointfex.com.bd',
      phone: '+880 1812-334455',
      roleName: 'CHRO',
    },
    {
      fullName: 'Rafiqul Alam',
      email: 'rafiq@pointfex.com.bd',
      phone: '+880 1713-445566',
      roleName: 'Project Manager',
    },
    {
      fullName: 'Farhana Yasmin',
      email: 'farhana@pointfex.com.bd',
      phone: '+880 1914-556677',
      roleName: 'Project Manager',
    },
    {
      fullName: 'Tanvir Ahmed',
      email: 'tanvir@pointfex.com.bd',
      phone: '+880 1615-667788',
      roleName: 'Developer',
    },
    {
      fullName: 'Sadia Rahman',
      email: 'sadia@pointfex.com.bd',
      phone: '+880 1716-778899',
      roleName: 'Developer',
    },
    {
      fullName: 'Mehedi Hasan',
      email: 'mehedi@pointfex.com.bd',
      phone: '+880 1817-889900',
      roleName: 'Developer',
    },
  ];

  const userByEmail = new Map<string, bigint>();
  for (const du of demoUsersSeed) {
    const existingUser = await prisma.user.findUnique({
      where: { email: du.email },
      select: { id: true },
    });
    if (existingUser) {
      userByEmail.set(du.email, existingUser.id);
      continue;
    }
    const role = await prisma.role.findUnique({ where: { name: du.roleName } });
    if (!role) continue;
    const created = await prisma.user.create({
      data: {
        fullName: du.fullName,
        email: du.email,
        password: demoPasswordHash,
        phone: du.phone,
        roleId: role.id,
        status: 'ACTIVE',
        isProtected: false,
      },
      select: { id: true },
    });
    userByEmail.set(du.email, created.id);
  }

  const ceoUser = await prisma.user.findUnique({
    where: { email: ceoEmail },
    select: { id: true },
  });
  const rafiqId = userByEmail.get('rafiq@pointfex.com.bd');
  const farhanaId = userByEmail.get('farhana@pointfex.com.bd');
  const tanvirId = userByEmail.get('tanvir@pointfex.com.bd');
  const sadiaId = userByEmail.get('sadia@pointfex.com.bd');
  const mehediId = userByEmail.get('mehedi@pointfex.com.bd');

  const demoTeams = [
    {
      name: 'DhakaPay FinTech Squad',
      description:
        'Mobile wallet & bKash/Nagad payment gateway integration for DhakaPay.',
      pmId: rafiqId,
      status: 'ACTIVE',
      dissolvedAt: null,
      memberIds: [tanvirId, sadiaId].filter((id): id is bigint => Boolean(id)),
    },
    {
      name: 'Padma Logistics Portal',
      description:
        'Nationwide courier tracking and Chattogram port dispatch dashboard.',
      pmId: farhanaId,
      status: 'ACTIVE',
      dissolvedAt: null,
      memberIds: [tanvirId, mehediId, rafiqId].filter(
        (id): id is bigint => Boolean(id),
      ),
    },
    {
      name: 'Sylhet E-Gov Pilot',
      description:
        'Completed municipal service portal pilot for Sylhet City Corporation.',
      pmId: rafiqId,
      status: 'DISSOLVED',
      dissolvedAt: new Date('2026-10-15T12:00:00Z'),
      memberIds: [sadiaId, mehediId].filter((id): id is bigint => Boolean(id)),
    },
  ];

  let createdDemoTeamCount = 0;
  for (const dt of demoTeams) {
    if (!dt.pmId) continue;
    const exists = await prisma.team.findUnique({
      where: { name: dt.name },
      select: { id: true },
    });
    if (exists) continue;
    const team = await prisma.team.create({
      data: {
        name: dt.name,
        description: dt.description,
        pmId: dt.pmId,
        status: dt.status,
        dissolvedAt: dt.dissolvedAt,
        createdById: ceoUser?.id ?? null,
      },
    });
    if (dt.memberIds.length > 0) {
      await prisma.teamMember.createMany({
        data: dt.memberIds.map((userId) => ({
          teamId: team.id,
          userId,
          addedById: ceoUser?.id ?? null,
        })),
      });
    }
    createdDemoTeamCount++;
  }
  if (createdDemoTeamCount > 0) {
    console.log(
      `Seeded ${createdDemoTeamCount} Bangladesh-relevant demo team(s).`,
    );
  }

  // 7. Seed modest Bangladesh-relevant demo projects (only when projects table is empty)
  const existingProjectsCount = await prisma.project.count();
  if (existingProjectsCount === 0) {
    const demoTeamsWithDetails = await prisma.team.findMany({
      where: {
        name: {
          in: [
            'DhakaPay FinTech Squad',
            'Padma Logistics Portal',
            'Sylhet E-Gov Pilot',
          ],
        },
      },
      include: {
        pm: { include: { role: true } },
        members: { include: { user: { include: { role: true } } } },
      },
    });
    const teamByName = new Map(demoTeamsWithDetails.map((t) => [t.name, t]));

    const teamDhakaPay = teamByName.get('DhakaPay FinTech Squad');
    const teamPadma = teamByName.get('Padma Logistics Portal');
    const teamSylhet = teamByName.get('Sylhet E-Gov Pilot');

    const createProjectWithSnapshot = async (input: {
      name: string;
      slug: string;
      description: string;
      status: 'ACTIVE' | 'ARCHIVED';
      team?: typeof teamDhakaPay;
      startDate?: Date;
      deadline?: Date;
      archivedAt?: Date | null;
      resources: Array<{
        resourceType: string;
        displayName: string;
        url: string;
        description: string;
      }>;
      milestones: Array<{
        title: string;
        description: string;
        dueDate: Date;
        status: string;
        completedAt?: Date | null;
      }>;
    }) => {
      const proj = await prisma.project.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          status: input.status,
          teamId: input.team?.id ?? null,
          startDate: input.startDate ?? null,
          deadline: input.deadline ?? null,
          archivedAt: input.archivedAt ?? null,
          createdById: ceoUser?.id ?? null,
        },
      });

      if (input.team) {
        await prisma.projectTeamSnapshot.create({
          data: {
            projectId: proj.id,
            teamId: input.team.id,
            teamName: input.team.name,
            pmId: input.team.pm.id,
            pmName: input.team.pm.fullName,
            pmEmail: input.team.pm.email,
            pmProfilePicture: input.team.pm.profilePicture,
          },
        });

        if (input.team.members.length > 0) {
          await prisma.projectTeamMember.createMany({
            data: input.team.members.map((m) => ({
              projectId: proj.id,
              userId: m.user.id,
              memberName: m.user.fullName,
              memberEmail: m.user.email,
              memberRole: m.user.role.name,
              memberProfilePicture: m.user.profilePicture,
            })),
          });
        }
      }

      if (input.resources.length > 0) {
        await prisma.projectResource.createMany({
          data: input.resources.map((r) => ({
            projectId: proj.id,
            resourceType: r.resourceType,
            displayName: r.displayName,
            url: r.url,
            description: r.description,
            createdById: ceoUser?.id ?? null,
          })),
        });
      }

      if (input.milestones.length > 0) {
        await prisma.projectMilestone.createMany({
          data: input.milestones.map((ms) => ({
            projectId: proj.id,
            title: ms.title,
            description: ms.description,
            dueDate: ms.dueDate,
            status: ms.status,
            completedAt: ms.completedAt ?? null,
            createdById: ceoUser?.id ?? null,
          })),
        });
      }
    };

    await createProjectWithSnapshot({
      name: 'DhakaPay Merchant Gateway v2',
      slug: 'dhakapay-merchant-gateway-v2',
      description:
        'QR merchant checkout, bKash/Nagad settlement reconciliation, and real-time merchant dashboard.',
      status: 'ACTIVE',
      team: teamDhakaPay,
      startDate: new Date('2026-11-01T00:00:00Z'),
      deadline: new Date('2026-12-10T23:59:59Z'),
      resources: [
        {
          resourceType: 'GITHUB_REPOSITORY',
          displayName: 'Gateway API & Settlement Service',
          url: 'https://github.com/pointfex-hq/dhakapay-gateway-api',
          description: 'NestJS payment settlement backend repository.',
        },
        {
          resourceType: 'FIGMA_DESIGN',
          displayName: 'Merchant Portal UI Kit',
          url: 'https://www.figma.com/file/dhakapay-merchant-ui',
          description: 'Approved Figma screens for Bangla & English merchant flows.',
        },
      ],
      milestones: [
        {
          title: 'Requirement Analysis & Compliance Sign-off',
          description: 'Finalize Bangladesh Bank settlement rules and API contract.',
          dueDate: new Date('2026-11-12T00:00:00Z'),
          status: 'COMPLETED',
          completedAt: new Date('2026-11-11T16:30:00Z'),
        },
        {
          title: 'Core Settlement Engine & Webhook Verification',
          description: 'Implement idempotent payout webhooks and ledger checks.',
          dueDate: new Date('2026-12-02T00:00:00Z'),
          status: 'IN_PROGRESS',
        },
      ],
    });

    await createProjectWithSnapshot({
      name: 'Padma Cargo Dispatch Portal',
      slug: 'padma-cargo-dispatch-portal',
      description:
        'Inter-district parcel tracking, Dhaka-Chattogram hub manifests, and fleet scheduling.',
      status: 'ACTIVE',
      team: teamPadma,
      startDate: new Date('2026-11-20T00:00:00Z'),
      deadline: new Date('2027-01-15T23:59:59Z'),
      resources: [
        {
          resourceType: 'SRS_DOCUMENT',
          displayName: 'Padma Logistics SRS v1.1',
          url: 'https://docs.pointfex.com.bd/srs/padma-logistics',
          description: 'Functional specification and route manifest schemas.',
        },
      ],
      milestones: [
        {
          title: 'Hub Routing & UI/UX Architecture',
          description: 'Design dispatch views for 64-district hub coordinators.',
          dueDate: new Date('2026-12-08T00:00:00Z'),
          status: 'IN_PROGRESS',
        },
      ],
    });

    await createProjectWithSnapshot({
      name: 'Sylhet Smart Citizen Portal',
      slug: 'sylhet-smart-citizen-portal',
      description:
        'Pro-bono municipal citizen feedback & trade license status tracker pilot.',
      status: 'ARCHIVED',
      team: teamSylhet,
      startDate: new Date('2026-08-01T00:00:00Z'),
      deadline: new Date('2026-10-12T23:59:59Z'),
      archivedAt: new Date('2026-10-10T14:00:00Z'),
      resources: [
        {
          resourceType: 'LIVE_DEMO',
          displayName: 'Sylhet Pilot Live Portal',
          url: 'https://sylhet-pilot.pointfex.com.bd',
          description: 'Public civic pilot deployment.',
        },
      ],
      milestones: [
        {
          title: 'Final UAT & Municipal Handover',
          description: 'Verified deployment with Sylhet civic team.',
          dueDate: new Date('2026-10-10T00:00:00Z'),
          status: 'COMPLETED',
          completedAt: new Date('2026-10-10T14:00:00Z'),
        },
      ],
    });

    await createProjectWithSnapshot({
      name: 'Pointfex Internal HR & Payroll Core',
      slug: 'pointfex-internal-hr-payroll-core',
      description:
        'Internal ERP module specification for upcoming employee payroll and leave management.',
      status: 'ACTIVE',
      startDate: new Date('2026-12-15T00:00:00Z'),
      deadline: new Date('2027-02-28T23:59:59Z'),
      resources: [
        {
          resourceType: 'PROJECT_CHARTER',
          displayName: 'Internal ERP Phase Charter',
          url: 'https://docs.pointfex.com.bd/charter/hr-payroll-core',
          description: 'Product roadmap and scope definition.',
        },
      ],
      milestones: [],
    });

    console.log('Seeded 4 Bangladesh-relevant demo projects.');
  }
}

main()
  .catch((error) => {
    console.error('Database seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
