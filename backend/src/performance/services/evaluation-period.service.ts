import { Injectable } from '@nestjs/common';
import { EvaluationPeriod, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { getEvaluationPeriodBounds } from '../performance.constants';

export interface EvaluationPeriodRef {
  id: number;
  periodKey: string;
  label: string;
  startAt: Date;
  endAt: Date;
  timezone: string;
  status: string;
}

@Injectable()
export class EvaluationPeriodService {
  constructor(private readonly prisma: PrismaService) {}

  toDto(period: EvaluationPeriod): EvaluationPeriodRef {
    return {
      id: Number(period.id),
      periodKey: period.periodKey,
      label: period.label,
      startAt: period.startAt,
      endAt: period.endAt,
      timezone: period.timezone,
      status: period.status,
    };
  }

  async ensurePeriodForDate(
    date: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<EvaluationPeriod> {
    const client = tx ?? this.prisma;
    const bounds = getEvaluationPeriodBounds(date);
    const existing = await client.evaluationPeriod.findUnique({
      where: { periodKey: bounds.periodKey },
    });
    if (existing) {
      return existing;
    }

    return client.evaluationPeriod.upsert({
      where: { periodKey: bounds.periodKey },
      update: {},
      create: {
        periodKey: bounds.periodKey,
        label: bounds.label,
        startAt: bounds.startAt,
        endAt: bounds.endAt,
        timezone: bounds.timezone,
        status: 'OPEN',
      },
    });
  }

  async getCurrentPeriod(): Promise<EvaluationPeriodRef> {
    const period = await this.ensurePeriodForDate(new Date());
    return this.toDto(period);
  }

  async listPeriods(): Promise<EvaluationPeriodRef[]> {
    await this.ensurePeriodForDate(new Date());
    const periods = await this.prisma.evaluationPeriod.findMany({
      orderBy: { startAt: 'desc' },
    });
    return periods.map((p) => this.toDto(p));
  }
}
