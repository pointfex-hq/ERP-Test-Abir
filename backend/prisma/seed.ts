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
    name: 'Authentication & Security',
    slug: 'auth',
    description:
      'Administrative security controls and protected-account oversight.',
    permissions: [
      {
        name: 'View Security Events',
        slug: 'security.view',
        description: 'Inspect security alerts and protected-account events.',
      },
      {
        name: 'Manage Security Controls',
        slug: 'security.manage',
        description: 'Perform administrative security operations.',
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

  // 2. Seed initial modules and predefined system permissions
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
}

main()
  .catch((error) => {
    console.error('Database seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
