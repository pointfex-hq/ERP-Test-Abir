import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  clamp0To100,
  computeXpForWeight,
  EXECUTIVE_EVAL_WEIGHTS,
  getEvaluationPeriodBounds,
  round2,
  TASK_EXEC_POOL_SHARE,
  TASK_PM_SHARE_WITH_EXEC,
} from '../src/performance/performance.constants';
import {
  EXCEL_PERFORMANCE_TASKS,
  PREVIOUS_TEAMS_AND_PROJECTS,
} from './kpi-excel-data';

type ExecCode = 'CTO' | 'CPO' | 'CFO' | 'CHRO';
type WeightCat = 'SMALL' | 'MEDIUM' | 'LARGE' | 'CRITICAL' | 'CUSTOM';

interface SeedUserSpec {
  key: string;
  fullName: string;
  email: string;
  phone: string;
  roleName: 'CHRO' | 'CTO' | 'CFO' | 'CPO' | 'Project Manager' | 'Developer';
}

interface SeedTeamSpec {
  name: string;
  description: string;
  pmKey: string;
  memberKeys: string[];
  projectName: string;
  projectSlug: string;
  projectDescription: string;
  repoUrl: string;
  figmaUrl: string;
  milestoneTitle: string;
}

const COMPANY_USERS: SeedUserSpec[] = [
  // C-Level Executives (CEO seeded separately from .env.local with password "asdasdasd")
  {
    key: 'naim',
    fullName: 'Soyebuzaman Naim',
    email: '2023200000066@seu.edu.bd',
    phone: '+880 1711-100001',
    roleName: 'CHRO',
  },
  {
    key: 'abir',
    fullName: 'A.R.M Abir Hasan',
    email: '2023100000176@seu.edu.bd',
    phone: '+880 1711-100002',
    roleName: 'CTO',
  },
  {
    key: 'rahid',
    fullName: 'MD. Ferdous Hasan Rahid',
    email: '2023100000546@seu.edu.bd',
    phone: '+880 1711-100003',
    roleName: 'CFO',
  },
  {
    key: 'azmainur',
    fullName: 'Kazi Azmainur Rahman',
    email: '2023100000562@seu.edu.bd',
    phone: '+880 1711-100004',
    roleName: 'CPO',
  },

  // Project Managers (6 dedicated PMs; CFO Rahid also acts as PM of Team Boron)
  {
    key: 'fahad',
    fullName: 'Md. Fahad Faisal',
    email: '2023200000136@seu.edu.bd',
    phone: '+880 1712-200001',
    roleName: 'Project Manager',
  },
  {
    key: 'esha',
    fullName: 'Suchana Jaman Esha',
    email: '2023100000146@seu.edu.bd',
    phone: '+880 1712-200002',
    roleName: 'Project Manager',
  },
  {
    key: 'ismail',
    fullName: 'Ismail Hossen',
    email: '2023200000493@seu.edu.bd',
    phone: '+880 1712-200003',
    roleName: 'Project Manager',
  },
  {
    key: 'iffat',
    fullName: 'Iffat Jahan',
    email: '2023200000517@seu.edu.bd',
    phone: '+880 1712-200004',
    roleName: 'Project Manager',
  },
  {
    key: 'iftakhairul',
    fullName: 'Iftakhairul Islam Chowdhury',
    email: '2023100000327@seu.edu.bd',
    phone: '+880 1712-200005',
    roleName: 'Project Manager',
  },
  {
    key: 'hafizur',
    fullName: 'Hafizur Rahman',
    email: '2022200000178@seu.edu.bd',
    phone: '+880 1712-200006',
    roleName: 'Project Manager',
  },

  // Developers (18)
  {
    key: 'kabbo',
    fullName: 'Tahsinul Hoque Kabbo',
    email: '2023100000454@seu.edu.bd',
    phone: '+880 1813-300001',
    roleName: 'Developer',
  },
  {
    key: 'sakib',
    fullName: 'Sakib',
    email: '2023100000440@seu.edu.bd',
    phone: '+880 1813-300002',
    roleName: 'Developer',
  },
  {
    key: 'jihad',
    fullName: 'Jihad Mia',
    email: '2023200000505@seu.edu.bd',
    phone: '+880 1813-300003',
    roleName: 'Developer',
  },
  {
    key: 'mostofa',
    fullName: 'Mostofa Mohi Uddin Ahmed',
    email: '2023200000578@seu.edu.bd',
    phone: '+880 1813-300004',
    roleName: 'Developer',
  },
  {
    key: 'toufiqul',
    fullName: 'Toufiqul Islam',
    email: '2023100000350@seu.edu.bd',
    phone: '+880 1813-300005',
    roleName: 'Developer',
  },
  {
    key: 'sifat',
    fullName: 'Sifat Ibne Mazib',
    email: '2023200000068@seu.edu.bd',
    phone: '+880 1813-300006',
    roleName: 'Developer',
  },
  {
    key: 'abed',
    fullName: 'Abed Hossain',
    email: '2023100000180@seu.edu.bd',
    phone: '+880 1813-300007',
    roleName: 'Developer',
  },
  {
    key: 'fahim',
    fullName: 'Fahim Uddin',
    email: '2023200000738@seu.edu.bd',
    phone: '+880 1813-300008',
    roleName: 'Developer',
  },
  {
    key: 'abonty',
    fullName: 'Fatima Jannat Abonty',
    email: '2023100000348@seu.edu.bd',
    phone: '+880 1813-300009',
    roleName: 'Developer',
  },
  {
    key: 'neela',
    fullName: 'Bithy Akter Neela',
    email: '2023100000512@seu.edu.bd',
    phone: '+880 1813-300010',
    roleName: 'Developer',
  },
  {
    key: 'jitu',
    fullName: 'Jihadul Islam Jitu',
    email: '2023100000453@seu.edu.bd',
    phone: '+880 1813-300011',
    roleName: 'Developer',
  },
  {
    key: 'shahariar',
    fullName: 'Md. Shahariar Mahmud',
    email: '2023200000406@seu.edu.bd',
    phone: '+880 1813-300012',
    roleName: 'Developer',
  },
  {
    key: 'pramit',
    fullName: 'Pramit Datta',
    email: '2023200000286@seu.edu.bd',
    phone: '+880 1813-300013',
    roleName: 'Developer',
  },
  {
    key: 'alvi',
    fullName: 'Md. Arifur Rahman Alvi',
    email: '2023200000511@seu.edu.bd',
    phone: '+880 1813-300014',
    roleName: 'Developer',
  },
  {
    key: 'tahmid',
    fullName: 'Tahsan Mohammad Tahmid',
    email: '2022200000017@seu.edu.bd',
    phone: '+880 1813-300015',
    roleName: 'Developer',
  },
  {
    key: 'soha',
    fullName: 'Janntun Nahar Soha',
    email: '2023000000125@seu.edu.bd',
    phone: '+880 1813-300016',
    roleName: 'Developer',
  },
  {
    key: 'turja',
    fullName: 'Turja Mondol',
    email: '2023100000404@seu.edu.bd',
    phone: '+880 1813-300017',
    roleName: 'Developer',
  },
  {
    key: 'sohan',
    fullName: 'Md. Sohan',
    email: '2023100000490@seu.edu.bd',
    phone: '+880 1813-300018',
    roleName: 'Developer',
  },
];

const TEAMS_AND_PROJECTS: SeedTeamSpec[] = [
  {
    name: 'Team Hydrogen',
    description:
      'Social campus discovery, live audio rooms, and community feed engineering for VibeWall.',
    pmKey: 'ismail',
    memberKeys: ['abonty', 'alvi', 'jitu'],
    projectName: 'VibeWall',
    projectSlug: 'vibewall',
    projectDescription:
      'Real-time community wall, rich media posts, reactions, and Campus creator analytics platform.',
    repoUrl: 'https://github.com/pointfex-hq/vibewall-platform',
    figmaUrl: 'https://www.figma.com/file/vibewall-design-system',
    milestoneTitle: 'Real-Time Feed & Media CDN Release',
  },
  {
    name: 'Team Helium',
    description:
      'Academic enrollment, attendance tracking, and fee billing suite for Student Management.',
    pmKey: 'iffat',
    memberKeys: ['jihad', 'pramit', 'mostofa'],
    projectName: 'Student Management',
    projectSlug: 'student-management',
    projectDescription:
      'Unified university student lifecycle ERP covering admissions, course scheduling, grades, and transcripts.',
    repoUrl: 'https://github.com/pointfex-hq/student-management-erp',
    figmaUrl: 'https://www.figma.com/file/student-management-portal',
    milestoneTitle: 'Semester Registration & Gradebook Engine',
  },
  {
    name: 'Team Lithium',
    description:
      'Bangladesh travel discovery, route planner, and verified local guide booking on TraverseBD.',
    pmKey: 'hafizur',
    memberKeys: ['azmainur', 'sifat', 'soha'],
    projectName: 'TraverseBD',
    projectSlug: 'traversebd',
    projectDescription:
      'Interactive Bangladesh tourism & eco-resort booking platform with curated itineraries across 64 districts.',
    repoUrl: 'https://github.com/pointfex-hq/traversebd-web',
    figmaUrl: 'https://www.figma.com/file/traversebd-ux-kit',
    milestoneTitle: 'District Explorer & Tour Package Checkout',
  },
  {
    name: 'Team Beryllium',
    description:
      'High-throughput multi-vendor e-commerce storefront and flash-sale inventory engine for Quantum Ecom.',
    pmKey: 'iftakhairul',
    memberKeys: ['sifat', 'tahmid', 'sakib'],
    projectName: 'Quantum Ecom',
    projectSlug: 'quantum-ecom',
    projectDescription:
      'Composable multi-vendor retail commerce platform with live stock locking, promo rules, and bKash/Nagad checkout.',
    repoUrl: 'https://github.com/pointfex-hq/quantum-ecom-core',
    figmaUrl: 'https://www.figma.com/file/quantum-ecom-storefront',
    milestoneTitle: 'Multi-Vendor Cart & Flash Sale Checkout',
  },
  {
    name: 'Team Boron',
    description:
      'AI-assisted legal clause search, case brief summarization, and compliance tracking for LawLens.',
    pmKey: 'rahid',
    memberKeys: ['fahim', 'abed', 'kabbo'],
    projectName: 'LawLens',
    projectSlug: 'lawlens',
    projectDescription:
      'Bangladesh legal research workspace indexing court precedents, contract redlining, and compliance citations.',
    repoUrl: 'https://github.com/pointfex-hq/lawlens-assistant',
    figmaUrl: 'https://www.figma.com/file/lawlens-workspace-ui',
    milestoneTitle: 'Precedent Semantic Search & Case Workspace',
  },
  {
    name: 'Team Carbon',
    description:
      'Peer-to-peer university marketplace, escrow chat, and textbook exchange for UniBazar.',
    pmKey: 'esha',
    memberKeys: ['mostofa', 'sohan', 'toufiqul', 'turja'],
    projectName: 'UniBazar',
    projectSlug: 'unibazar',
    projectDescription:
      'Verified campus buy-and-sell marketplace with dorm pickup spots, instant buyer chat, and seller ratings.',
    repoUrl: 'https://github.com/pointfex-hq/unibazar-marketplace',
    figmaUrl: 'https://www.figma.com/file/unibazar-mobile-first',
    milestoneTitle: 'Campus Listing Moderation & Escrow Messaging',
  },
  {
    name: 'Team Nitrogen',
    description:
      'Turf booking, weekend futsal tournaments, and live match scorecards on KhelaHobe.',
    pmKey: 'fahad',
    memberKeys: ['sakib', 'shahariar', 'neela'],
    projectName: 'KhelaHobe',
    projectSlug: 'khelahobe',
    projectDescription:
      'Sports arena slot booking, team matchmaking, and local tournament bracket platform across Dhaka and Chattogram.',
    repoUrl: 'https://github.com/pointfex-hq/khelahobe-app',
    figmaUrl: 'https://www.figma.com/file/khelahobe-booking-ui',
    milestoneTitle: 'Slot Booking Calendar & Live Bracket Engine',
  },
];

function weightToCategory(weight: number): WeightCat {
  if (weight === 1) return 'SMALL';
  if (weight === 3) return 'MEDIUM';
  if (weight === 5) return 'LARGE';
  if (weight === 7) return 'CRITICAL';
  return 'CUSTOM';
}

export async function seedPointfexCompanyData(
  prisma: PrismaClient,
  ceoEmail: string,
): Promise<void> {
  const passwordHash = await bcrypt.hash('asdasdasd', 10);

  const ceoUser = await prisma.user.findUnique({
    where: { email: ceoEmail },
    select: { id: true },
  });
  if (!ceoUser) {
    console.warn('CEO user not found; skipping Pointfex company seed.');
    return;
  }

  // 1. Ensure all 28 employees exist with initial password "asdasdasd"
  const userIdByKey = new Map<string, bigint>();
  const userMetaByKey = new Map<string, SeedUserSpec>();
  for (const spec of COMPANY_USERS) {
    userMetaByKey.set(spec.key, spec);
    const existing = await prisma.user.findUnique({
      where: { email: spec.email },
      select: { id: true },
    });
    if (existing) {
      userIdByKey.set(spec.key, existing.id);
      continue;
    }
    const role = await prisma.role.findUnique({
      where: { name: spec.roleName },
      select: { id: true },
    });
    if (!role) {
      throw new Error(`Missing required role "${spec.roleName}" in database.`);
    }
    const created = await prisma.user.create({
      data: {
        fullName: spec.fullName,
        email: spec.email,
        password: passwordHash,
        phone: spec.phone,
        roleId: role.id,
        status: 'ACTIVE',
        isProtected: false,
      },
      select: { id: true },
    });
    userIdByKey.set(spec.key, created.id);
  }
  console.log(`Verified/seeded ${COMPANY_USERS.length} Pointfex employees.`);

  const idOf = (key: string): bigint => {
    const id = userIdByKey.get(key);
    if (!id) throw new Error(`Missing user id for key "${key}"`);
    return id;
  };

  const ctoId = idOf('abir');
  const cfoId = idOf('rahid');
  const chroId = idOf('naim');
  const cpoId = idOf('azmainur');

  // 2. Seed all 7 Active Teams & Members (idempotent - keep existing untouched)
  for (const spec of TEAMS_AND_PROJECTS) {
    const pmId = idOf(spec.pmKey);
    const exists = await prisma.team.findUnique({
      where: { name: spec.name },
      select: { id: true },
    });
    if (exists) continue;
    const team = await prisma.team.create({
      data: {
        name: spec.name,
        description: spec.description,
        pmId,
        status: 'ACTIVE',
        createdById: ceoUser.id,
      },
    });
    await prisma.teamMember.createMany({
      data: spec.memberKeys.map((mk) => ({
        teamId: team.id,
        userId: idOf(mk),
        addedById: ceoUser.id,
      })),
    });
  }

  // 2b. Seed all 7 Previous Teams as DISSOLVED (idempotent)
  const previousEndedAt = new Date('2026-11-18T12:00:00Z');
  for (const spec of PREVIOUS_TEAMS_AND_PROJECTS) {
    const pmId = idOf(spec.pmKey);
    const exists = await prisma.team.findUnique({
      where: { name: spec.name },
      select: { id: true, status: true },
    });
    if (!exists) {
      const team = await prisma.team.create({
        data: {
          name: spec.name,
          description: spec.description,
          pmId,
          status: 'DISSOLVED',
          dissolvedAt: previousEndedAt,
          createdAt: new Date('2026-10-28T06:00:00Z'),
          createdById: ceoUser.id,
        },
      });
      await prisma.teamMember.createMany({
        data: spec.memberKeys.map((mk) => ({
          teamId: team.id,
          userId: idOf(mk),
          addedById: ceoUser.id,
          joinedAt: new Date('2026-10-28T06:00:00Z'),
        })),
      });
    } else if (exists.status !== 'DISSOLVED') {
      await prisma.team.update({
        where: { id: exists.id },
        data: { status: 'DISSOLVED', dissolvedAt: previousEndedAt },
      });
    }
  }

  // 3. Ensure all 7 Active Projects & all 7 Previous ARCHIVED Projects + Snapshots + Milestones
  const createProjectWithSnapshot = async (input: {
    teamName: string;
    projectName: string;
    projectSlug: string;
    projectDescription: string;
    status: 'ACTIVE' | 'ARCHIVED';
    startDate: Date;
    deadline: Date;
    archivedAt?: Date | null;
    repoUrl?: string;
    figmaUrl?: string;
    milestoneTitle: string;
  }) => {
    const existing = await prisma.project.findUnique({
      where: { slug: input.projectSlug },
      select: { id: true, status: true },
    });
    if (existing) {
      if (input.status === 'ARCHIVED' && existing.status !== 'ARCHIVED') {
        await prisma.project.update({
          where: { id: existing.id },
          data: { status: 'ARCHIVED', archivedAt: input.archivedAt ?? previousEndedAt },
        });
      }
      return;
    }

    const team = await prisma.team.findUnique({
      where: { name: input.teamName },
      include: {
        pm: { include: { role: true } },
        members: { include: { user: { include: { role: true } } } },
      },
    });
    if (!team) return;

    const project = await prisma.project.create({
      data: {
        name: input.projectName,
        slug: input.projectSlug,
        description: input.projectDescription,
        status: input.status,
        teamId: team.id,
        startDate: input.startDate,
        deadline: input.deadline,
        archivedAt: input.archivedAt ?? null,
        createdById: ceoUser.id,
      },
    });

    await prisma.projectTeamSnapshot.create({
      data: {
        projectId: project.id,
        teamId: team.id,
        teamName: team.name,
        pmId: team.pm.id,
        pmName: team.pm.fullName,
        pmEmail: team.pm.email,
        pmProfilePicture: team.pm.profilePicture,
      },
    });

    if (team.members.length > 0) {
      await prisma.projectTeamMember.createMany({
        data: team.members.map((m) => ({
          projectId: project.id,
          userId: m.user.id,
          memberName: m.user.fullName,
          memberEmail: m.user.email,
          memberRole: m.user.role.name,
          memberProfilePicture: m.user.profilePicture,
        })),
      });
    }

    if (input.repoUrl || input.figmaUrl) {
      const resources = [];
      if (input.repoUrl) {
        resources.push({
          projectId: project.id,
          resourceType: 'GITHUB_REPOSITORY',
          displayName: `${input.projectName} Repository`,
          url: input.repoUrl,
          description: 'Main application backend and frontend monorepo.',
          createdById: ceoUser.id,
        });
      }
      if (input.figmaUrl) {
        resources.push({
          projectId: project.id,
          resourceType: 'FIGMA_DESIGN',
          displayName: `${input.projectName} UI Kit`,
          url: input.figmaUrl,
          description: 'Design system components and interactive prototypes.',
          createdById: ceoUser.id,
        });
      }
      if (resources.length > 0) {
        await prisma.projectResource.createMany({ data: resources });
      }
    }

    await prisma.projectMilestone.createMany({
      data:
        input.status === 'ARCHIVED'
          ? [
              {
                projectId: project.id,
                title: input.milestoneTitle,
                description: 'Previous sprint delivery & final presentation handover.',
                dueDate: input.deadline,
                status: 'COMPLETED',
                completedAt: input.archivedAt ?? input.deadline,
                createdById: ceoUser.id,
              },
            ]
          : [
              {
                projectId: project.id,
                title: 'Core Architecture & Schema Sign-off',
                description: 'Initial domain models, RBAC policies, and UI skeleton.',
                dueDate: new Date('2026-11-10T00:00:00Z'),
                status: 'COMPLETED',
                completedAt: new Date('2026-11-09T17:00:00Z'),
                createdById: ceoUser.id,
              },
              {
                projectId: project.id,
                title: input.milestoneTitle,
                description: 'Feature implementation, integration tests, and UAT pass.',
                dueDate: new Date('2026-12-20T00:00:00Z'),
                status: 'IN_PROGRESS',
                createdById: ceoUser.id,
              },
            ],
    });
  };

  for (const spec of TEAMS_AND_PROJECTS) {
    await createProjectWithSnapshot({
      teamName: spec.name,
      projectName: spec.projectName,
      projectSlug: spec.projectSlug,
      projectDescription: spec.projectDescription,
      status: 'ACTIVE',
      startDate: new Date('2026-10-20T00:00:00Z'),
      deadline: new Date('2027-01-31T23:59:59Z'),
      repoUrl: spec.repoUrl,
      figmaUrl: spec.figmaUrl,
      milestoneTitle: spec.milestoneTitle,
    });
  }

  for (const spec of PREVIOUS_TEAMS_AND_PROJECTS) {
    await createProjectWithSnapshot({
      teamName: spec.name,
      projectName: spec.projectName,
      projectSlug: spec.projectSlug,
      projectDescription: spec.projectDescription,
      status: 'ARCHIVED',
      startDate: new Date('2026-10-28T00:00:00Z'),
      deadline: new Date('2026-11-18T12:00:00Z'),
      archivedAt: previousEndedAt,
      milestoneTitle: `${spec.projectName} Final Delivery & Archive`,
    });
  }
  console.log('Verified/seeded 7 active + 7 dissolved previous Pointfex teams and projects.');

  // 4. Ensure 5 Fixed Evaluation Periods covering Previous + Current Excel sheets (Oct 28 -> Dec 2, 2026)
  const excelWeekRefs = [
    '2026-10-31T06:00:00Z',
    '2026-11-07T06:00:00Z',
    '2026-11-14T06:00:00Z',
    '2026-11-21T06:00:00Z',
    '2026-11-28T06:00:00Z',
  ];
  const periods: Array<{ id: bigint; startAt: Date; endAt: Date; periodKey: string }> = [];
  for (let i = 0; i < excelWeekRefs.length; i++) {
    const bounds = getEvaluationPeriodBounds(new Date(excelWeekRefs[i]));
    const period = await prisma.evaluationPeriod.upsert({
      where: { periodKey: bounds.periodKey },
      update: {},
      create: {
        periodKey: bounds.periodKey,
        label: bounds.label,
        startAt: bounds.startAt,
        endAt: bounds.endAt,
        timezone: bounds.timezone,
        status: i === excelWeekRefs.length - 1 ? 'OPEN' : 'CLOSED',
      },
    });
    periods.push({
      id: period.id,
      startAt: period.startAt,
      endAt: period.endAt,
      periodKey: period.periodKey,
    });
  }

  const currentNowBounds = getEvaluationPeriodBounds(new Date());
  if (!periods.some((p) => p.periodKey === currentNowBounds.periodKey)) {
    const extraPeriod = await prisma.evaluationPeriod.upsert({
      where: { periodKey: currentNowBounds.periodKey },
      update: {},
      create: {
        periodKey: currentNowBounds.periodKey,
        label: currentNowBounds.label,
        startAt: currentNowBounds.startAt,
        endAt: currentNowBounds.endAt,
        timezone: currentNowBounds.timezone,
        status: 'OPEN',
      },
    });
    periods.push({
      id: extraPeriod.id,
      startAt: extraPeriod.startAt,
      endAt: extraPeriod.endAt,
      periodKey: extraPeriod.periodKey,
    });
  }

  const periodByKey = new Map(periods.map((p) => [p.periodKey, p]));
  const resolvePeriodForDate = (isoDate: string) => {
    const key = getEvaluationPeriodBounds(new Date(`${isoDate}T06:00:00Z`)).periodKey;
    return periodByKey.get(key) ?? periods[periods.length - 1];
  };

  // 5. Re-seed Tasks & Performance KPI/XP strictly from the 14 Excel team sheets (idempotent)
  const excelMarker = await prisma.task.findFirst({
    where: {
      title:
        'Project Charter Documentation & Scope Definition (VibeWall 10-Day MVP Baseline)',
    },
    select: { id: true },
  });

  if (!excelMarker) {
    // Remove previous synthetic task/performance records without touching users, teams, projects, or finance
    await prisma.kpiHistoryEntry.deleteMany();
    await prisma.disciplinaryAction.deleteMany();
    await prisma.taskEvaluatorScore.deleteMany();
    await prisma.taskSatisfactionSummary.deleteMany();
    await prisma.squadWeeklyKpi.deleteMany();
    await prisma.employeeWeeklyKpi.deleteMany();
    await prisma.xpTransaction.deleteMany();
    await prisma.taskWeightHistory.deleteMany();
    await prisma.taskWeight.deleteMany();
    await prisma.taskAttachment.deleteMany();
    await prisma.taskComment.deleteMany();
    await prisma.taskAssignment.deleteMany();
    await prisma.task.deleteMany();
    await prisma.user.updateMany({ data: { xpBalance: 0 } });

    const allProjects = await prisma.project.findMany({
      where: { teamId: { not: null } },
      select: { id: true, slug: true, teamId: true, name: true },
    });
    const projectBySlug = new Map(allProjects.map((p) => [p.slug, p]));

    const chunkArray = <T>(arr: T[], size: number): T[][] => {
      const chunks: T[][] = [];
      for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
      }
      return chunks;
    };

    let taskCounter = 1001;
    const preparedTasks = EXCEL_PERFORMANCE_TASKS.map((spec) => {
      const proj = projectBySlug.get(spec.projectSlug);
      if (!proj || !proj.teamId) {
        throw new Error(`Missing project/team for slug "${spec.projectSlug}"`);
      }
      const period = resolvePeriodForDate(spec.deadline);
      const assignedAt = new Date(`${spec.assignedDate}T04:00:00Z`);
      const deadlineAt = new Date(`${spec.deadline}T06:00:00Z`);
      const completedAt = new Date(`${spec.deadline}T06:30:00Z`);
      const pmId = idOf(spec.pmKey);
      const assigneeId = idOf(spec.assigneeKey);
      const taskNumber = `TSK-${taskCounter++}`;
      const isWeightApproved =
        spec.book === 'previous' || spec.chroScore !== null || spec.isChroNote;

      return {
        spec,
        proj,
        period,
        assignedAt,
        deadlineAt,
        completedAt,
        pmId,
        assigneeId,
        taskNumber,
        isWeightApproved,
      };
    });

    const createdTasks: Array<
      (typeof preparedTasks)[number] & {
        taskId: bigint;
        taskWeightId: bigint | null;
      }
    > = [];
    for (const batch of chunkArray(preparedTasks, 5)) {
      const results = await Promise.all(
        batch.map(async (item) => {
          const { spec, proj, period, assignedAt, deadlineAt, completedAt, pmId, assigneeId, taskNumber, isWeightApproved } =
            item;
          const weightVal = spec.weight;
          const category = weightVal !== null ? weightToCategory(weightVal) : null;
          const hasChroOnly = spec.pmScore === null && spec.chroScore !== null;
          const proposerId = hasChroOnly ? chroId : pmId;

          const created = await prisma.task.create({
            data: {
              taskNumber,
              title: spec.title,
              description: `${spec.description}${spec.excelStatus ? ` [Excel Status: ${spec.excelStatus}]` : ''}`,
              projectId: proj.id,
              assignedToId: assigneeId,
              assignedPeriodId: period.id,
              priority:
                (weightVal ?? 0) >= 5
                  ? 'HIGH'
                  : (weightVal ?? 0) >= 3
                    ? 'MEDIUM'
                    : 'LOW',
              status: spec.erpStatus,
              deadline: deadlineAt,
              completedAt: spec.erpStatus === 'COMPLETED' ? completedAt : null,
              createdAt: assignedAt,
              assignments: {
                create: {
                  assignedById: proposerId,
                  assignedToId: assigneeId,
                  assignmentNote: spec.isChroNote
                    ? 'CHRO team review / presentation evaluation.'
                    : `Imported from ${spec.teamName} KPI tracker.`,
                  isCurrent: true,
                  assignedAt,
                },
              },
              ...(weightVal !== null && category !== null
                ? {
                    taskWeight: {
                      create: {
                        category,
                        proposedWeight: weightVal,
                        approvedWeight: isWeightApproved ? weightVal : null,
                        status: isWeightApproved ? 'APPROVED' : 'PENDING',
                        proposedById: proposerId,
                        reviewedById: isWeightApproved ? chroId : null,
                        reviewedAt: isWeightApproved
                          ? new Date(assignedAt.getTime() + 3600 * 1000)
                          : null,
                        reviewNote: isWeightApproved
                          ? 'Verified from team KPI sheet.'
                          : 'Pending CHRO weight verification.',
                      },
                    },
                  }
                : {}),
            },
            select: { id: true, taskWeight: { select: { id: true } } },
          });
          return { ...item, taskId: created.id, taskWeightId: created.taskWeight?.id ?? null };
        }),
      );
      createdTasks.push(...results);
    }

    // Wait: TaskWeightHistory requires taskId too, so let's insert TaskWeightHistory cleanly via createMany
    const weightHistoryRows: Array<{
      taskWeightId: bigint;
      taskId: bigint;
      action: string;
      category: string;
      proposedWeight: number;
      approvedWeight: number | null;
      status: string;
      actorId: bigint;
      createdAt: Date;
    }> = [];

    for (const ct of createdTasks) {
      if (!ct.taskWeightId || ct.spec.weight === null) continue;
      const category = weightToCategory(ct.spec.weight);
      const hasChroOnly = ct.spec.pmScore === null && ct.spec.chroScore !== null;
      const proposerId = hasChroOnly ? chroId : ct.pmId;
      weightHistoryRows.push({
        taskWeightId: ct.taskWeightId,
        taskId: ct.taskId,
        action: 'PROPOSED',
        category,
        proposedWeight: ct.spec.weight,
        approvedWeight: null,
        status: 'PENDING',
        actorId: proposerId,
        createdAt: ct.assignedAt,
      });
      if (ct.isWeightApproved) {
        weightHistoryRows.push({
          taskWeightId: ct.taskWeightId,
          taskId: ct.taskId,
          action: 'CHRO_APPROVED',
          category,
          proposedWeight: ct.spec.weight,
          approvedWeight: ct.spec.weight,
          status: 'APPROVED',
          actorId: chroId,
          createdAt: new Date(ct.assignedAt.getTime() + 3600 * 1000),
        });
      }
    }
    if (weightHistoryRows.length > 0) {
      await prisma.taskWeightHistory.createMany({ data: weightHistoryRows });
    }

    // Create TaskSatisfactionSummary + TaskEvaluatorScores for evaluated tasks
    const evaluatedItems = createdTasks.filter(
      (ct) =>
        ct.spec.erpStatus === 'COMPLETED' &&
        (ct.spec.pmScore !== null || ct.spec.chroScore !== null),
    );
    const kpiHistoryRows: Array<{
      userId: bigint;
      evaluationPeriodId: bigint;
      teamId: bigint;
      taskId: bigint;
      eventType: string;
      previousScore: null;
      updatedScore: number;
      pmScore: number | null;
      componentsSnapshot: Record<string, { score: number; approvalStatus: string }>;
      reason: string;
      authorizedById: bigint;
      createdAt: Date;
    }> = [];

    for (const batch of chunkArray(evaluatedItems, 5)) {
      await Promise.all(
        batch.map(async (item) => {
          const { spec, proj, period, completedAt, pmId, assigneeId, taskId } = item;
          const hasPm = spec.pmScore !== null;
          const hasChro = spec.chroScore !== null;

          let officialScore = 0;
          const evaluatorRows: Array<{
            taskId: bigint;
            component: string;
            weight: number;
            evaluatorId: bigint;
            score: number;
            approvalStatus: string;
            submittedAt: Date;
            approvedById: bigint;
            approvedAt: Date;
          }> = [];

          if (hasPm && hasChro) {
            officialScore = round2(
              spec.pmScore! * TASK_PM_SHARE_WITH_EXEC +
                spec.chroScore! * TASK_EXEC_POOL_SHARE,
            );
            evaluatorRows.push(
              {
                taskId,
                component: 'PM',
                weight: TASK_PM_SHARE_WITH_EXEC,
                evaluatorId: pmId,
                score: spec.pmScore!,
                approvalStatus: 'APPROVED',
                submittedAt: completedAt,
                approvedById: pmId,
                approvedAt: completedAt,
              },
              {
                taskId,
                component: 'CHRO',
                weight: TASK_EXEC_POOL_SHARE,
                evaluatorId: chroId,
                score: spec.chroScore!,
                approvalStatus: 'APPROVED',
                submittedAt: completedAt,
                approvedById: chroId,
                approvedAt: new Date(completedAt.getTime() + 3600 * 1000),
              },
            );
          } else if (hasPm) {
            officialScore = round2(spec.pmScore!);
            evaluatorRows.push({
              taskId,
              component: 'PM',
              weight: 1,
              evaluatorId: pmId,
              score: spec.pmScore!,
              approvalStatus: 'APPROVED',
              submittedAt: completedAt,
              approvedById: pmId,
              approvedAt: completedAt,
            });
          } else if (hasChro) {
            officialScore = round2(spec.chroScore!);
            evaluatorRows.push({
              taskId,
              component: 'CHRO',
              weight: 1,
              evaluatorId: chroId,
              score: spec.chroScore!,
              approvalStatus: 'APPROVED',
              submittedAt: completedAt,
              approvedById: chroId,
              approvedAt: completedAt,
            });
          }

          await prisma.taskSatisfactionSummary.create({
            data: {
              taskId,
              employeeId: assigneeId,
              projectId: proj.id,
              teamId: proj.teamId!,
              evaluationPeriodId: period.id,
              pmScore: hasPm ? round2(spec.pmScore!) : null,
              officialScore,
              status: 'AVAILABLE',
              pmSubmittedById: hasPm ? pmId : chroId,
              pmSubmittedAt: completedAt,
              evaluatorScores: {
                create: evaluatorRows,
              },
            },
          });

          kpiHistoryRows.push({
            userId: assigneeId,
            evaluationPeriodId: period.id,
            teamId: proj.teamId!,
            taskId,
            eventType: hasPm ? 'PM_EVALUATION_SUBMITTED' : 'EXECUTIVE_SCORE_ADJUSTED',
            previousScore: null,
            updatedScore: officialScore,
            pmScore: hasPm ? round2(spec.pmScore!) : null,
            componentsSnapshot: Object.fromEntries(
              evaluatorRows.map((c) => [
                c.component,
                { score: c.score, approvalStatus: 'APPROVED' },
              ]),
            ),
            reason:
              hasPm && hasChro
                ? 'PM & CHRO satisfaction scores recorded from team KPI sheet.'
                : hasPm
                  ? 'PM satisfaction score recorded from team KPI sheet.'
                  : 'CHRO review / presentation evaluation recorded from team KPI sheet.',
            authorizedById: hasPm ? pmId : chroId,
            createdAt: completedAt,
          });
        }),
      );
    }

    if (kpiHistoryRows.length > 0) {
      await prisma.kpiHistoryEntry.createMany({ data: kpiHistoryRows });
    }

    // Credit XP chronologically per user
    const xpTasksSorted = [...createdTasks]
      .filter((ct) => ct.spec.awardXp && ct.spec.weight !== null && ct.spec.weight > 0)
      .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());

    const xpRunningBalance = new Map<string, number>();
    const xpTxRows: Array<{
      userId: bigint;
      taskId: bigint;
      transactionType: string;
      xpDelta: number;
      previousBalance: number;
      newBalance: number;
      previousWeight: null;
      newWeight: number;
      authorizedById: bigint;
      referenceNote: string;
      createdAt: Date;
    }> = [];

    for (const item of xpTasksSorted) {
      const delta = computeXpForWeight(item.spec.weight!);
      if (delta <= 0) continue;
      const uidKey = item.assigneeId.toString();
      const prevBal = xpRunningBalance.get(uidKey) ?? 0;
      const newBal = prevBal + delta;
      xpRunningBalance.set(uidKey, newBal);
      xpTxRows.push({
        userId: item.assigneeId,
        taskId: item.taskId,
        transactionType: 'TASK_COMPLETION',
        xpDelta: delta,
        previousBalance: prevBal,
        newBalance: newBal,
        previousWeight: null,
        newWeight: item.spec.weight!,
        authorizedById: item.isWeightApproved ? chroId : item.pmId,
        referenceNote: `${item.taskNumber} (${item.spec.teamName}) completion XP`,
        createdAt: item.completedAt,
      });
    }
    if (xpTxRows.length > 0) {
      await prisma.xpTransaction.createMany({ data: xpTxRows });
    }

    for (const batch of chunkArray(Array.from(xpRunningBalance.entries()), 5)) {
      await Promise.all(
        batch.map(([uidStr, xp]) =>
          prisma.user.update({
            where: { id: BigInt(uidStr) },
            data: { xpBalance: xp },
          }),
        ),
      );
    }

    // 6. Reconcile SquadWeeklyKpi and EmployeeWeeklyKpi across all users & periods (both active and previous teams)
    const allUsersList = await prisma.user.findMany({
      select: { id: true },
    });
    const allCompletedTasks = await prisma.task.findMany({
      where: { status: 'COMPLETED' },
      include: {
        project: { select: { teamId: true } },
        satisfactionSummary: true,
      },
    });
    const allActiveMemberships = await prisma.teamMember.findMany({
      where: { team: { status: 'ACTIVE' } },
      select: { userId: true, teamId: true },
    });
    const allActiveManaged = await prisma.team.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, pmId: true },
    });

    const activeTeamsByUser = new Map<string, Set<string>>();
    for (const m of allActiveMemberships) {
      const k = m.userId.toString();
      if (!activeTeamsByUser.has(k)) activeTeamsByUser.set(k, new Set());
      activeTeamsByUser.get(k)!.add(m.teamId.toString());
    }
    for (const t of allActiveManaged) {
      const k = t.pmId.toString();
      if (!activeTeamsByUser.has(k)) activeTeamsByUser.set(k, new Set());
      activeTeamsByUser.get(k)!.add(t.id.toString());
    }

    const squadKpiRows: Array<{
      userId: bigint;
      teamId: bigint;
      evaluationPeriodId: bigint;
      rawKpi: number | null;
      status: string;
      completedTaskCount: number;
      evaluatedTaskCount: number;
    }> = [];
    const empKpiRows: Array<{
      userId: bigint;
      evaluationPeriodId: bigint;
      preDeductionKpi: number | null;
      deductionTotal: number;
      finalKpi: number | null;
      status: string;
    }> = [];

    for (const u of allUsersList) {
      const empId = u.id;
      const empKey = empId.toString();
      const baseTeamIds = activeTeamsByUser.get(empKey) ?? new Set<string>();

      for (const period of periods) {
        const periodTasks = allCompletedTasks.filter(
          (t) => t.assignedToId === empId && t.assignedPeriodId === period.id,
        );
        const periodTeamIds = new Set<string>(baseTeamIds);
        for (const pt of periodTasks) {
          if (pt.project?.teamId) {
            periodTeamIds.add(pt.project.teamId.toString());
          }
        }

        const squadScores: number[] = [];
        let hasPendingSquad = false;
        for (const tIdStr of periodTeamIds) {
          const tId = BigInt(tIdStr);
          const inSquad = periodTasks.filter((pt) => pt.project?.teamId === tId);
          const evaluated = inSquad.filter(
            (pt) =>
              pt.satisfactionSummary?.status === 'AVAILABLE' &&
              pt.satisfactionSummary.officialScore !== null,
          );
          let status: 'AVAILABLE' | 'PENDING' | 'N_A' = 'N_A';
          let rawKpi: number | null = null;
          if (inSquad.length > 0) {
            if (evaluated.length === 0) {
              status = 'PENDING';
              hasPendingSquad = true;
            } else {
              status = 'AVAILABLE';
              rawKpi = round2(
                evaluated.reduce(
                  (s, pt) => s + (pt.satisfactionSummary!.officialScore ?? 0),
                  0,
                ) / evaluated.length,
              );
              squadScores.push(rawKpi);
            }
          }
          if (status !== 'N_A' || baseTeamIds.has(tIdStr)) {
            squadKpiRows.push({
              userId: empId,
              teamId: tId,
              evaluationPeriodId: period.id,
              rawKpi,
              status,
              completedTaskCount: inSquad.length,
              evaluatedTaskCount: evaluated.length,
            });
          }
        }

        const preDeductionKpi =
          squadScores.length > 0
            ? round2(squadScores.reduce((a, b) => a + b, 0) / squadScores.length)
            : null;
        const overallStatus =
          squadScores.length > 0
            ? 'AVAILABLE'
            : hasPendingSquad
              ? 'PENDING'
              : 'N_A';

        empKpiRows.push({
          userId: empId,
          evaluationPeriodId: period.id,
          preDeductionKpi,
          deductionTotal: 0,
          finalKpi: preDeductionKpi,
          status: overallStatus,
        });
      }
    }

    if (squadKpiRows.length > 0) {
      await prisma.squadWeeklyKpi.createMany({ data: squadKpiRows });
    }
    if (empKpiRows.length > 0) {
      await prisma.employeeWeeklyKpi.createMany({ data: empKpiRows });
    }

    console.log(
      `Seeded Excel Performance & Team Tasks: ${createdTasks.length} tasks across 14 teams (7 active + 7 archived), ${xpTxRows.length} XP transactions, ${kpiHistoryRows.length} evaluations.`,
    );
  }

  // 7. Keep Executive Weekly Evaluations seeded if missing
  if ((await prisma.executiveWeeklyEvaluation.count()) === 0) {
    const execIdMap: Record<ExecCode, bigint> = {
      CTO: ctoId,
      CPO: cpoId,
      CFO: cfoId,
      CHRO: chroId,
    };
    const execTargets: Array<{
      targetKey: ExecCode;
      targetId: bigint;
      scoresByWeek: number[];
      note: string;
    }> = [
      {
        targetKey: 'CTO',
        targetId: ctoId,
        scoresByWeek: [88, 91, 93, 92, 92],
        note: 'Consistent platform scalability, architecture reviews, and release uptime.',
      },
      {
        targetKey: 'CFO',
        targetId: cfoId,
        scoresByWeek: [86, 89, 90, 91, 91],
        note: 'Strong cloud budget discipline alongside direct Team Boron PM delivery.',
      },
      {
        targetKey: 'CHRO',
        targetId: chroId,
        scoresByWeek: [90, 92, 94, 93, 93],
        note: 'Fair weight calibrations and high squad morale across all 7 teams.',
      },
      {
        targetKey: 'CPO',
        targetId: cpoId,
        scoresByWeek: [87, 89, 91, 90, 90],
        note: 'Sharp roadmap prioritization and hands-on TraverseBD squad contribution.',
      },
    ];

    const execRows: Array<{
      targetUserId: bigint;
      evaluationPeriodId: bigint;
      component: 'CEO' | ExecCode;
      weight: number;
      evaluatorId: bigint;
      score: number;
      note: string;
    }> = [];

    for (let weekIdx = 0; weekIdx < periods.length; weekIdx++) {
      const p = periods[weekIdx];
      for (const target of execTargets) {
        const base = target.scoresByWeek[weekIdx] ?? 90;
        for (const peerKey of ['CTO', 'CFO', 'CHRO', 'CPO'] as const) {
          execRows.push({
            targetUserId: target.targetId,
            evaluationPeriodId: p.id,
            component: peerKey,
            weight: EXECUTIVE_EVAL_WEIGHTS[peerKey],
            evaluatorId: execIdMap[peerKey],
            score: clamp0To100(base - ((weekIdx + peerKey.length) % 4) + 1),
            note: `${peerKey} weekly 25% peer evaluation.`,
          });
        }
      }
    }
    await prisma.executiveWeeklyEvaluation.createMany({ data: execRows });
  }
}
