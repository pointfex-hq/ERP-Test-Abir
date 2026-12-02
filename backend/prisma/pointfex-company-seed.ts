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

const WORKSTREAM_TITLES: Record<string, string[]> = {
  vibewall: [
    'Build campus story carousel & reaction bar',
    'Implement WebSocket live post comment stream',
    'Optimize feed cursor pagination & image compression',
    'Add creator post engagement breakdown drawer',
  ],
  'student-management': [
    'Implement section capacity & prerequisite validator',
    'Build automated tuition invoice & waiver ledger',
    'Create faculty attendance bulk CSV importer',
    'Finalize semester transcript PDF generator',
  ],
  traversebd: [
    'Build interactive 64-district destination map tiles',
    'Integrate resort room availability date picker',
    'Implement verified local guide booking flow',
    'Add offline Bangla itinerary summary export',
  ],
  'quantum-ecom': [
    'Implement distributed Redis cart stock reservation',
    'Build multi-vendor order split & payout webhook',
    'Optimize product catalog faceted filter indexing',
    'Add flash-sale countdown & voucher validation',
  ],
  lawlens: [
    'Build statute citation parser & case linker',
    'Implement side-by-side contract clause diff view',
    'Add court docket timeline & reminder alerts',
    'Optimize Bengali/English bilingual judgment search',
  ],
  unibazar: [
    'Build university email verification & campus badge',
    'Implement buyer-seller real-time offer thread',
    'Add marketplace feed geospatial dorm filtering',
    'Build moderation queue for flagged listings',
  ],
  khelahobe: [
    'Build hourly turf slot collision guard API',
    'Implement knockout tournament bracket generator',
    'Add split-payment squad booking confirmation',
    'Build live match scorecard & MVP voting widget',
  ],
};

const WEIGHT_BY_INDEX: Array<{ category: WeightCat; weight: number; priority: string }> = [
  { category: 'MEDIUM', weight: 3, priority: 'MEDIUM' },
  { category: 'LARGE', weight: 5, priority: 'HIGH' },
  { category: 'CUSTOM', weight: 4, priority: 'MEDIUM' },
  { category: 'CRITICAL', weight: 7, priority: 'URGENT' },
];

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

  // 2. Seed all 7 Teams & Members (idempotent)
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

  // 3. Seed all 7 Projects + Snapshots + Resources + Milestones
  if ((await prisma.project.count()) === 0) {
    for (const spec of TEAMS_AND_PROJECTS) {
      const team = await prisma.team.findUnique({
        where: { name: spec.name },
        include: {
          pm: { include: { role: true } },
          members: { include: { user: { include: { role: true } } } },
        },
      });
      if (!team) continue;

      const project = await prisma.project.create({
        data: {
          name: spec.projectName,
          slug: spec.projectSlug,
          description: spec.projectDescription,
          status: 'ACTIVE',
          teamId: team.id,
          startDate: new Date('2026-10-20T00:00:00Z'),
          deadline: new Date('2027-01-31T23:59:59Z'),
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

      await prisma.projectResource.createMany({
        data: [
          {
            projectId: project.id,
            resourceType: 'GITHUB_REPOSITORY',
            displayName: `${spec.projectName} Repository`,
            url: spec.repoUrl,
            description: 'Main application backend and frontend monorepo.',
            createdById: ceoUser.id,
          },
          {
            projectId: project.id,
            resourceType: 'FIGMA_DESIGN',
            displayName: `${spec.projectName} UI Kit`,
            url: spec.figmaUrl,
            description: 'Design system components and interactive prototypes.',
            createdById: ceoUser.id,
          },
        ],
      });

      await prisma.projectMilestone.createMany({
        data: [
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
            title: spec.milestoneTitle,
            description: 'Feature implementation, integration tests, and UAT pass.',
            dueDate: new Date('2026-12-20T00:00:00Z'),
            status: 'IN_PROGRESS',
            createdById: ceoUser.id,
          },
        ],
      });
    }
    console.log('Seeded 7 Pointfex teams and 7 active projects.');
  }

  // 4. Seed 4 Weekly Evaluation Periods + Tasks + Weights + XP + KPIs + Exec Evaluations
  if ((await prisma.task.count()) > 0) {
    return;
  }

  const now = new Date();
  const weekOffsets = [21, 14, 7, 0];
  const periods: Array<{ id: bigint; startAt: Date; endAt: Date; periodKey: string }> = [];
  for (const daysAgo of weekOffsets) {
    const refDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const bounds = getEvaluationPeriodBounds(refDate);
    const period = await prisma.evaluationPeriod.upsert({
      where: { periodKey: bounds.periodKey },
      update: {},
      create: {
        periodKey: bounds.periodKey,
        label: bounds.label,
        startAt: bounds.startAt,
        endAt: bounds.endAt,
        timezone: bounds.timezone,
        status: daysAgo === 0 ? 'OPEN' : 'CLOSED',
      },
    });
    periods.push({
      id: period.id,
      startAt: period.startAt,
      endAt: period.endAt,
      periodKey: period.periodKey,
    });
  }
  const [pW3, pW2, pW1, pCurr] = periods;

  const projects = await prisma.project.findMany({
    where: { teamId: { not: null } },
    select: { id: true, slug: true, teamId: true, name: true },
  });
  const projectBySlug = new Map(projects.map((p) => [p.slug, p]));

  let taskCounter = 1001;
  const nextTaskNumber = () => `TSK-${taskCounter++}`;

  const xpRunningBalance = new Map<string, number>();
  const creditXp = async (input: {
    userId: bigint;
    taskId: bigint;
    type: string;
    delta: number;
    prevWeight: number | null;
    newWeight: number | null;
    authorizedById: bigint;
    note: string;
    at: Date;
  }) => {
    const key = input.userId.toString();
    const prevBal = xpRunningBalance.get(key) ?? 0;
    const newBal = prevBal + input.delta;
    xpRunningBalance.set(key, newBal);
    await prisma.xpTransaction.create({
      data: {
        userId: input.userId,
        taskId: input.taskId,
        transactionType: input.type,
        xpDelta: input.delta,
        previousBalance: prevBal,
        newBalance: newBal,
        previousWeight: input.prevWeight,
        newWeight: input.newWeight,
        authorizedById: input.authorizedById,
        referenceNote: input.note,
        createdAt: input.at,
      },
    });
  };

  // Company-level active strategic tasks (2)
  const companyTaskSpecs = [
    {
      title: 'Finalize Q4 Cloud & Database Scaling Budget',
      description:
        'Audit staging and production Postgres capacity ahead of Quantum Ecom and UniBazar traffic spikes.',
      assignedById: ceoUser.id,
      assignedToId: ctoId,
      priority: 'HIGH',
      status: 'IN_PROGRESS',
    },
    {
      title: 'Q4 Engineering KPI Calibration & Policy Brief',
      description:
        'Publish team evaluation rubrics and onboarding checklist for all 7 Pointfex squads.',
      assignedById: ceoUser.id,
      assignedToId: chroId,
      priority: 'MEDIUM',
      status: 'TODO',
    },
  ];
  for (const ct of companyTaskSpecs) {
    const taskNumber = nextTaskNumber();
    const t = await prisma.task.create({
      data: {
        taskNumber,
        title: ct.title,
        description: ct.description,
        projectId: null,
        assignedToId: ct.assignedToId,
        assignedPeriodId: pCurr.id,
        priority: ct.priority,
        status: ct.status,
        deadline: new Date(pCurr.startAt.getTime() + 6 * 24 * 3600 * 1000),
      },
    });
    await prisma.taskAssignment.create({
      data: {
        taskId: t.id,
        assignedById: ct.assignedById,
        assignedToId: ct.assignedToId,
        assignmentNote: 'Executive priority item for current week.',
        isCurrent: true,
      },
    });
  }

  // Active current-week Kanban tasks across all 7 projects (including PENDING weights for CHRO queue)
  for (let sIdx = 0; sIdx < TEAMS_AND_PROJECTS.length; sIdx++) {
    const spec = TEAMS_AND_PROJECTS[sIdx];
    const proj = projectBySlug.get(spec.projectSlug);
    if (!proj || !proj.teamId) continue;
    const pmId = idOf(spec.pmKey);
    const titles = WORKSTREAM_TITLES[spec.projectSlug] ?? ['Deliver sprint feature'];

    // Active Task A (IN_REVIEW or IN_PROGRESS)
    const devAId = idOf(spec.memberKeys[0]);
    const statusA = sIdx % 2 === 0 ? 'IN_REVIEW' : 'IN_PROGRESS';
    const taskA = await prisma.task.create({
      data: {
        taskNumber: nextTaskNumber(),
        title: `[Sprint] ${titles[0]}`,
        description: `${spec.projectName} active sprint deliverable handled by ${userMetaByKey.get(spec.memberKeys[0])?.fullName}.`,
        projectId: proj.id,
        assignedToId: devAId,
        assignedPeriodId: pCurr.id,
        priority: sIdx % 3 === 0 ? 'URGENT' : 'HIGH',
        status: statusA,
        deadline: new Date(pCurr.startAt.getTime() + 5 * 24 * 3600 * 1000),
      },
    });
    await prisma.taskAssignment.create({
      data: {
        taskId: taskA.id,
        assignedById: pmId,
        assignedToId: devAId,
        assignmentNote: 'Current sprint flagship deliverable.',
        isCurrent: true,
      },
    });
    if (statusA === 'IN_REVIEW') {
      await prisma.taskComment.create({
        data: {
          taskId: taskA.id,
          userId: devAId,
          content: 'PR submitted and integration suite verified locally. Ready for PM review.',
        },
      });
      await prisma.taskAttachment.create({
        data: {
          taskId: taskA.id,
          uploadedById: devAId,
          fileName: `${spec.projectName} Sprint PR`,
          fileUrl: `${spec.repoUrl}/pull/${12 + sIdx}`,
          fileType: 'CODE',
        },
      });
    }
    const weightStatusA = sIdx < 4 ? 'PENDING' : 'APPROVED';
    const twA = await prisma.taskWeight.create({
      data: {
        taskId: taskA.id,
        category: 'LARGE',
        proposedWeight: 5,
        approvedWeight: weightStatusA === 'APPROVED' ? 5 : null,
        status: weightStatusA,
        proposedById: pmId,
        reviewedById: weightStatusA === 'APPROVED' ? chroId : null,
        reviewedAt: weightStatusA === 'APPROVED' ? new Date(pCurr.startAt.getTime() + 6 * 3600 * 1000) : null,
        reviewNote:
          weightStatusA === 'PENDING'
            ? `Pending CHRO verification for ${spec.projectName} sprint scope.`
            : 'Verified against sprint technical complexity.',
      },
    });
    await prisma.taskWeightHistory.create({
      data: {
        taskWeightId: twA.id,
        taskId: taskA.id,
        action: weightStatusA === 'PENDING' ? 'PROPOSED' : 'CHRO_APPROVED',
        category: 'LARGE',
        proposedWeight: 5,
        approvedWeight: weightStatusA === 'APPROVED' ? 5 : null,
        status: weightStatusA,
        actorId: weightStatusA === 'PENDING' ? pmId : chroId,
      },
    });

    // Active Task B (TODO or BLOCKED)
    const devBKey = spec.memberKeys[1 % spec.memberKeys.length];
    const devBId = idOf(devBKey);
    const statusB = sIdx === 3 || sIdx === 5 ? 'BLOCKED' : 'TODO';
    const taskB = await prisma.task.create({
      data: {
        taskNumber: nextTaskNumber(),
        title: `[Backlog] ${titles[1 % titles.length]}`,
        description: `${spec.projectName} queued milestone module.`,
        projectId: proj.id,
        assignedToId: devBId,
        assignedPeriodId: pCurr.id,
        priority: 'MEDIUM',
        status: statusB,
        deadline: new Date(pCurr.startAt.getTime() + 6 * 24 * 3600 * 1000),
      },
    });
    await prisma.taskAssignment.create({
      data: {
        taskId: taskB.id,
        assignedById: pmId,
        assignedToId: devBId,
        assignmentNote: statusB === 'BLOCKED' ? 'Waiting on staging webhook credentials.' : 'Ready to pick up next.',
        isCurrent: true,
      },
    });
  }

  // Helper to create a completed + evaluated task across any week
  const execIdMap: Record<ExecCode, bigint> = {
    CTO: ctoId,
    CPO: cpoId,
    CFO: cfoId,
    CHRO: chroId,
  };

  const createCompletedPerfTask = async (cfg: {
    title: string;
    description: string;
    projectId: bigint;
    teamId: bigint;
    assignedById: bigint;
    assignedToId: bigint;
    period: { id: bigint; startAt: Date };
    priority: string;
    category: WeightCat;
    proposedWeight: number;
    approvedWeight: number | null;
    weightStatus: 'APPROVED' | 'PENDING';
    weightAdjustedFrom?: number;
    pmScore: number;
    execAdjustments?: Partial<Record<ExecCode, number>>;
    dayOffsetHours?: number;
  }) => {
    const taskNumber = nextTaskNumber();
    const offset = cfg.dayOffsetHours ?? 8;
    const assignedAt = new Date(cfg.period.startAt.getTime() + offset * 3600 * 1000);
    const completedAt = new Date(cfg.period.startAt.getTime() + (offset + 44) * 3600 * 1000);

    const task = await prisma.task.create({
      data: {
        taskNumber,
        title: cfg.title,
        description: cfg.description,
        projectId: cfg.projectId,
        assignedToId: cfg.assignedToId,
        assignedPeriodId: cfg.period.id,
        priority: cfg.priority,
        status: 'COMPLETED',
        deadline: new Date(cfg.period.startAt.getTime() + 108 * 3600 * 1000),
        completedAt,
        createdAt: assignedAt,
      },
    });

    await prisma.taskAssignment.create({
      data: {
        taskId: task.id,
        assignedById: cfg.assignedById,
        assignedToId: cfg.assignedToId,
        assignmentNote: 'Assigned within weekly sprint plan.',
        isCurrent: true,
        assignedAt,
      },
    });

    const isPendingWeight = cfg.weightStatus === 'PENDING';
    const tw = await prisma.taskWeight.create({
      data: {
        taskId: task.id,
        category: cfg.category,
        proposedWeight: cfg.proposedWeight,
        approvedWeight: isPendingWeight ? null : cfg.approvedWeight,
        status: cfg.weightStatus,
        proposedById: cfg.assignedById,
        reviewedById: isPendingWeight ? null : chroId,
        reviewedAt: isPendingWeight ? null : new Date(assignedAt.getTime() + 4 * 3600 * 1000),
        reviewNote: isPendingWeight
          ? 'Provisional XP credited; awaiting CHRO weight verification.'
          : cfg.weightAdjustedFrom
            ? `CHRO adjusted weight ${cfg.weightAdjustedFrom} -> ${cfg.approvedWeight} after architecture audit.`
            : 'Reviewed and verified by CHRO.',
      },
    });

    await prisma.taskWeightHistory.create({
      data: {
        taskWeightId: tw.id,
        taskId: task.id,
        action: 'PROPOSED',
        category: cfg.category,
        proposedWeight: cfg.proposedWeight,
        status: 'PENDING',
        actorId: cfg.assignedById,
        createdAt: assignedAt,
      },
    });

    if (cfg.weightStatus === 'APPROVED' && cfg.approvedWeight !== null) {
      if (cfg.weightAdjustedFrom) {
        await prisma.taskWeightHistory.create({
          data: {
            taskWeightId: tw.id,
            taskId: task.id,
            action: 'CHRO_APPROVED',
            category: cfg.category,
            proposedWeight: cfg.proposedWeight,
            approvedWeight: cfg.weightAdjustedFrom,
            status: 'APPROVED',
            actorId: chroId,
            createdAt: new Date(assignedAt.getTime() + 3 * 3600 * 1000),
          },
        });
        await creditXp({
          userId: cfg.assignedToId,
          taskId: task.id,
          type: 'TASK_COMPLETION',
          delta: computeXpForWeight(cfg.weightAdjustedFrom),
          prevWeight: null,
          newWeight: cfg.weightAdjustedFrom,
          authorizedById: cfg.assignedById,
          note: `Task ${taskNumber} completion XP credited`,
          at: completedAt,
        });
        await prisma.taskWeightHistory.create({
          data: {
            taskWeightId: tw.id,
            taskId: task.id,
            action: 'CHRO_POST_MODIFIED',
            category: cfg.category,
            proposedWeight: cfg.proposedWeight,
            approvedWeight: cfg.approvedWeight,
            status: 'APPROVED',
            actorId: chroId,
            note: 'Post-completion scope upgrade.',
            createdAt: new Date(completedAt.getTime() + 3 * 3600 * 1000),
          },
        });
        await creditXp({
          userId: cfg.assignedToId,
          taskId: task.id,
          type: 'TASK_WEIGHT_ADJUSTMENT',
          delta: computeXpForWeight(cfg.approvedWeight - cfg.weightAdjustedFrom),
          prevWeight: cfg.weightAdjustedFrom,
          newWeight: cfg.approvedWeight,
          authorizedById: chroId,
          note: `Weight updated ${cfg.weightAdjustedFrom} -> ${cfg.approvedWeight}`,
          at: new Date(completedAt.getTime() + 3 * 3600 * 1000),
        });
      } else {
        await prisma.taskWeightHistory.create({
          data: {
            taskWeightId: tw.id,
            taskId: task.id,
            action: 'CHRO_APPROVED',
            category: cfg.category,
            proposedWeight: cfg.proposedWeight,
            approvedWeight: cfg.approvedWeight,
            status: 'APPROVED',
            actorId: chroId,
            createdAt: new Date(assignedAt.getTime() + 3 * 3600 * 1000),
          },
        });
        await creditXp({
          userId: cfg.assignedToId,
          taskId: task.id,
          type: 'TASK_COMPLETION',
          delta: computeXpForWeight(cfg.approvedWeight),
          prevWeight: null,
          newWeight: cfg.approvedWeight,
          authorizedById: chroId,
          note: `Task ${taskNumber} completion XP credited`,
          at: completedAt,
        });
      }
    } else {
      // Provisional XP credited immediately without waiting for CHRO confirmation
      await creditXp({
        userId: cfg.assignedToId,
        taskId: task.id,
        type: 'TASK_COMPLETION',
        delta: computeXpForWeight(cfg.proposedWeight),
        prevWeight: null,
        newWeight: cfg.proposedWeight,
        authorizedById: cfg.assignedById,
        note: `Provisional completion XP (${cfg.proposedWeight} = ${computeXpForWeight(cfg.proposedWeight)} XP)`,
        at: completedAt,
      });
    }

    const execEntries = Object.entries(cfg.execAdjustments ?? {}) as Array<[ExecCode, number]>;
    const hasExecAdj = execEntries.length > 0;
    const pmWeight = hasExecAdj ? TASK_PM_SHARE_WITH_EXEC : 1;
    const eachExecWeight = hasExecAdj ? round2(TASK_EXEC_POOL_SHARE / execEntries.length) : 0;

    const components = [
      {
        component: 'PM' as const,
        score: cfg.pmScore,
        weight: pmWeight,
        byId: cfg.assignedById,
      },
      ...execEntries.map(([comp, score]) => ({
        component: comp,
        score,
        weight: eachExecWeight,
        byId: execIdMap[comp],
      })),
    ];

    const officialScore = hasExecAdj
      ? round2(
          cfg.pmScore * TASK_PM_SHARE_WITH_EXEC +
            execEntries.reduce(
              (acc, [, sc]) => acc + sc * (TASK_EXEC_POOL_SHARE / execEntries.length),
              0,
            ),
        )
      : round2(cfg.pmScore);

    const summary = await prisma.taskSatisfactionSummary.create({
      data: {
        taskId: task.id,
        employeeId: cfg.assignedToId,
        projectId: cfg.projectId,
        teamId: cfg.teamId,
        evaluationPeriodId: cfg.period.id,
        pmScore: cfg.pmScore,
        officialScore,
        status: 'AVAILABLE',
        pmSubmittedById: cfg.assignedById,
        pmSubmittedAt: completedAt,
      },
    });

    for (const comp of components) {
      await prisma.taskEvaluatorScore.create({
        data: {
          summaryId: summary.id,
          taskId: task.id,
          component: comp.component,
          weight: comp.weight,
          evaluatorId: comp.byId,
          score: comp.score,
          approvalStatus: 'APPROVED',
          submittedAt: completedAt,
          approvedById: comp.byId,
          approvedAt: new Date(completedAt.getTime() + 5 * 3600 * 1000),
        },
      });
    }

    await prisma.kpiHistoryEntry.create({
      data: {
        userId: cfg.assignedToId,
        evaluationPeriodId: cfg.period.id,
        teamId: cfg.teamId,
        taskId: task.id,
        eventType: 'PM_EVALUATION_SUBMITTED',
        previousScore: null,
        updatedScore: officialScore,
        pmScore: cfg.pmScore,
        componentsSnapshot: Object.fromEntries(
          components.map((c) => [
            c.component,
            { score: c.score, approvalStatus: 'APPROVED' },
          ]),
        ),
        reason: hasExecAdj
          ? 'PM satisfaction submitted with executive score adjustment'
          : 'PM completed satisfaction evaluation',
        authorizedById: cfg.assignedById,
        createdAt: completedAt,
      },
    });
  };

  // 5. Populate realistic weekly completed evaluated tasks across all 7 squads and 4 periods
  for (let teamIdx = 0; teamIdx < TEAMS_AND_PROJECTS.length; teamIdx++) {
    const spec = TEAMS_AND_PROJECTS[teamIdx];
    const proj = projectBySlug.get(spec.projectSlug);
    if (!proj || !proj.teamId) continue;

    const pmId = idOf(spec.pmKey);
    const titles = WORKSTREAM_TITLES[spec.projectSlug] ?? ['Deliver sprint feature'];

    // Members complete evaluated tasks across Weeks -3, -2, -1, Current (with 3 intentional N/A cases)
    for (let memIdx = 0; memIdx < spec.memberKeys.length; memIdx++) {
      const mKey = spec.memberKeys[memIdx];
      const memberId = idOf(mKey);

      for (let weekIdx = 0; weekIdx < periods.length; weekIdx++) {
        if (mKey === 'turja' && weekIdx === 1) continue; // Turja inactive Week -2
        if (mKey === 'jihad' && weekIdx === 0) continue; // Jihad inactive Week -3
        if (mKey === 'mostofa' && spec.projectSlug === 'unibazar' && weekIdx === 0) continue; // Partial squad N/A

        const wt = WEIGHT_BY_INDEX[(teamIdx + memIdx + weekIdx) % WEIGHT_BY_INDEX.length];
        const baseScore = 79 + ((teamIdx * 3 + memIdx * 5 + weekIdx * 2) % 17);
        const isPostAdjustedExample =
          mKey === 'sakib' && spec.projectSlug === 'quantum-ecom' && weekIdx === 1;
        const isProvisionalWeight = weekIdx === 3 && memIdx % 2 === 1;

        // Only a subset of tasks have optional C-level score adjustments (Rule #5)
        let execAdjustments: Partial<Record<ExecCode, number>> | undefined;
        if ((teamIdx + memIdx + weekIdx) % 5 === 0) {
          execAdjustments = { CTO: clamp0To100(baseScore + 5) };
        } else if (mKey === 'azmainur' && weekIdx === 2) {
          execAdjustments = { CTO: clamp0To100(baseScore + 4), CHRO: clamp0To100(baseScore + 2) };
        }

        await createCompletedPerfTask({
          title: `${titles[(memIdx + weekIdx) % titles.length]} (${periods[weekIdx].periodKey})`,
          description: `Weekly sprint deliverable for ${spec.projectName} by ${userMetaByKey.get(mKey)?.fullName}.`,
          projectId: proj.id,
          teamId: proj.teamId,
          assignedById: pmId,
          assignedToId: memberId,
          period: periods[weekIdx],
          priority: wt.priority,
          category: wt.category,
          proposedWeight: isPostAdjustedExample ? 5 : wt.weight,
          approvedWeight: isProvisionalWeight ? null : isPostAdjustedExample ? 7 : wt.weight,
          weightStatus: isProvisionalWeight ? 'PENDING' : 'APPROVED',
          weightAdjustedFrom: isPostAdjustedExample ? 5 : undefined,
          pmScore: baseScore,
          execAdjustments,
          dayOffsetHours: 6 + memIdx * 4,
        });
      }
    }

    // PM / CFO-as-PM evaluated deliverables (Week -2, Week -1, Current Week)
    for (const weekIdx of [1, 2, 3]) {
      const pmScore = 87 + ((teamIdx * 2 + weekIdx) % 9);
      const isPendingWeight = weekIdx === 3;
      await createCompletedPerfTask({
        title: `${spec.projectName} Sprint Governance & Release Audit (${periods[weekIdx].periodKey})`,
        description: `Architecture sign-off, blocker resolution, and weekly delivery review led by ${userMetaByKey.get(spec.pmKey)?.fullName}.`,
        projectId: proj.id,
        teamId: proj.teamId,
        assignedById: pmId,
        assignedToId: pmId,
        period: periods[weekIdx],
        priority: 'HIGH',
        category: 'LARGE',
        proposedWeight: 5,
        approvedWeight: isPendingWeight ? null : 5,
        weightStatus: isPendingWeight ? 'PENDING' : 'APPROVED',
        pmScore,
        execAdjustments: weekIdx === 2 ? { CTO: clamp0To100(pmScore + 3) } : undefined,
        dayOffsetHours: 24,
      });
    }
  }

  // 6. Persist cached XP balances for every user
  for (const [uidStr, xp] of xpRunningBalance.entries()) {
    await prisma.user.update({
      where: { id: BigInt(uidStr) },
      data: { xpBalance: xp },
    });
  }

  // 7. Disciplinary deductions (2 realistic examples on AVAILABLE weeks)
  const turjaId = idOf('turja');
  const abedId = idOf('abed');
  const disciplinarySeed = [
    {
      userId: turjaId,
      period: pW1,
      points: 6,
      reason: 'Missed Friday release freeze handoff without advance notice.',
    },
    {
      userId: abedId,
      period: pW2,
      points: 5,
      reason: 'Unresolved staging PR review blockers delayed LawLens QA.',
    },
  ];
  for (const d of disciplinarySeed) {
    const rawTasks = await prisma.taskSatisfactionSummary.findMany({
      where: { employeeId: d.userId, evaluationPeriodId: d.period.id, status: 'AVAILABLE' },
      select: { officialScore: true },
    });
    const avg =
      rawTasks.length > 0
        ? round2(rawTasks.reduce((s, r) => s + (r.officialScore ?? 0), 0) / rawTasks.length)
        : 85;
    const updatedKpi = clamp0To100(round2(avg - d.points));

    await prisma.disciplinaryAction.create({
      data: {
        userId: d.userId,
        evaluationPeriodId: d.period.id,
        deductionPoints: d.points,
        reason: d.reason,
        authorizedById: chroId,
        previousKpi: avg,
        updatedKpi,
        createdAt: new Date(d.period.startAt.getTime() + 120 * 3600 * 1000),
      },
    });
    await prisma.kpiHistoryEntry.create({
      data: {
        userId: d.userId,
        evaluationPeriodId: d.period.id,
        eventType: 'DISCIPLINARY_DEDUCTION',
        previousScore: avg,
        updatedScore: updatedKpi,
        scoreDelta: -d.points,
        reason: d.reason,
        authorizedById: chroId,
        createdAt: new Date(d.period.startAt.getTime() + 120 * 3600 * 1000),
      },
    });
  }

  // 8. Reconcile SquadWeeklyKpi and EmployeeWeeklyKpi across all 28 company users & all 4 periods
  for (const spec of COMPANY_USERS) {
    const empId = idOf(spec.key);
    const [memberships, managed] = await Promise.all([
      prisma.teamMember.findMany({
        where: { userId: empId, team: { status: 'ACTIVE' } },
        select: { teamId: true },
      }),
      prisma.team.findMany({
        where: { pmId: empId, status: 'ACTIVE' },
        select: { id: true },
      }),
    ]);
    const userTeamIds = Array.from(
      new Set([
        ...memberships.map((m) => m.teamId.toString()),
        ...managed.map((t) => t.id.toString()),
      ]),
    ).map((s) => BigInt(s));

    for (const period of periods) {
      const periodTasks = await prisma.task.findMany({
        where: {
          assignedToId: empId,
          assignedPeriodId: period.id,
          status: 'COMPLETED',
        },
        include: {
          project: { select: { teamId: true } },
          satisfactionSummary: true,
        },
      });

      const squadScores: number[] = [];
      let hasPendingSquad = false;
      for (const tId of userTeamIds) {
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
        await prisma.squadWeeklyKpi.create({
          data: {
            userId: empId,
            teamId: tId,
            evaluationPeriodId: period.id,
            rawKpi,
            status,
            completedTaskCount: inSquad.length,
            evaluatedTaskCount: evaluated.length,
          },
        });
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

      const dedAgg = await prisma.disciplinaryAction.aggregate({
        where: { userId: empId, evaluationPeriodId: period.id },
        _sum: { deductionPoints: true },
      });
      const dedTotal =
        overallStatus === 'AVAILABLE'
          ? round2(dedAgg._sum.deductionPoints ?? 0)
          : 0;
      const finalKpi =
        overallStatus === 'AVAILABLE' && preDeductionKpi !== null
          ? clamp0To100(round2(preDeductionKpi - dedTotal))
          : null;

      await prisma.employeeWeeklyKpi.create({
        data: {
          userId: empId,
          evaluationPeriodId: period.id,
          preDeductionKpi,
          deductionTotal: dedTotal,
          finalKpi,
          status: overallStatus,
        },
      });
    }
  }

  // 9. Executive Weekly Evaluations (25% each for CTO, CFO, CHRO, CPO; CEO only optional override)
  const execTargets: Array<{
    targetKey: ExecCode;
    targetId: bigint;
    scoresByWeek: number[];
    note: string;
  }> = [
    {
      targetKey: 'CTO',
      targetId: ctoId,
      scoresByWeek: [88, 91, 93, 92],
      note: 'Consistent platform scalability, architecture reviews, and release uptime.',
    },
    {
      targetKey: 'CFO',
      targetId: cfoId,
      scoresByWeek: [86, 89, 90, 91],
      note: 'Strong cloud budget discipline alongside direct Team Boron PM delivery.',
    },
    {
      targetKey: 'CHRO',
      targetId: chroId,
      scoresByWeek: [90, 92, 94, 93],
      note: 'Fair weight calibrations and high squad morale across all 7 teams.',
    },
    {
      targetKey: 'CPO',
      targetId: cpoId,
      scoresByWeek: [87, 89, 91, 90],
      note: 'Sharp roadmap prioritization and hands-on TraverseBD squad contribution.',
    },
  ];

  const execRows: Array<{
    targetUserId: bigint;
    periodId: bigint;
    component: 'CEO' | ExecCode;
    evaluatorId: bigint;
    score: number;
    note: string;
  }> = [];

  for (let weekIdx = 0; weekIdx < periods.length; weekIdx++) {
    const p = periods[weekIdx];
    for (const target of execTargets) {
      const base = target.scoresByWeek[weekIdx];
      // CEO optionally overrides only 1 executive (CTO in W-1) as a demo of CEO 60% override
      if (weekIdx === 2 && target.targetKey === 'CTO') {
        execRows.push({
          targetUserId: target.targetId,
          periodId: p.id,
          component: 'CEO',
          evaluatorId: ceoUser.id,
          score: 96,
          note: 'CEO override boost for zero-downtime infra rollout.',
        });
      }
      for (const peerKey of ['CTO', 'CFO', 'CHRO', 'CPO'] as const) {
        if (weekIdx === 3 && peerKey === 'CFO') continue;
        execRows.push({
          targetUserId: target.targetId,
          periodId: p.id,
          component: peerKey,
          evaluatorId: execIdMap[peerKey],
          score: clamp0To100(base - ((weekIdx + peerKey.length) % 4) + 1),
          note: `${peerKey} weekly 25% peer evaluation.`,
        });
      }
    }
  }

  for (const er of execRows) {
    await prisma.executiveWeeklyEvaluation.create({
      data: {
        targetUserId: er.targetUserId,
        evaluationPeriodId: er.periodId,
        component: er.component,
        weight: EXECUTIVE_EVAL_WEIGHTS[er.component],
        evaluatorId: er.evaluatorId,
        score: er.score,
        note: er.note,
      },
    });
  }

  console.log(
    `Seeded full Pointfex dataset: 29 users (including CEO), 7 teams, 7 projects, ${taskCounter - 1001} tasks, 4 weekly periods, XP ledger & KPIs.`,
  );
}
