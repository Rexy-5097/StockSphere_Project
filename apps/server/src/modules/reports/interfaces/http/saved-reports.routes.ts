import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import { z } from 'zod';
import { ApiResponse } from '../../../../core/http/response.js';
import { SavedReportsUseCase } from '../../application/usecases/saved-reports.usecase.js';
import { AnalyticsRepositoryAdapter } from '../../infrastructure/persistence/analytics.repository.adapter.js';
import {
  GetExportUseCase,
  type ExportFormat,
  type ExportReport,
} from '../../application/usecases/get-export.usecase.js';

import { requirePermission } from '../../../../core/http/auth.middleware.js';

const SaveReportSchema = z.object({
  name: z.string().min(2).max(150),
  reportType: z.enum([
    'inventory',
    'low-stock',
    'out-of-stock',
    'dead-stock',
    'abc-analysis',
    'xyz-analysis',
    'movements',
    'warehouse',
    'fast-moving',
    'slow-moving',
    'aging',
    'turnover',
  ]),
  filters: z.record(z.unknown()),
});

const IdParamSchema = z.object({ id: z.string().uuid() });

function buildMeta(req: FastifyRequest) {
  const reqObj = req as unknown as Record<string, unknown>;
  return {
    requestId: String(reqObj.requestId ?? 'unknown'),
    correlationId: String(reqObj.correlationId ?? 'unknown'),
    timestamp: new Date().toISOString(),
  };
}

async function savedReportsRoutes(fastify: FastifyInstance) {
  const uc = new SavedReportsUseCase();
  const repo = new AnalyticsRepositoryAdapter();
  const exportUC = new GetExportUseCase(repo);

  // POST /analytics/saved-reports
  fastify.post(
    '/analytics/saved-reports',
    { preHandler: requirePermission('reports.write') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const body = SaveReportSchema.parse(req.body);
      const reqObj = req as unknown as Record<string, unknown>;
      const userId = typeof reqObj.userId === 'string' ? reqObj.userId : undefined;
      const saved = await uc.save({ ...body, createdBy: userId });
      return reply.code(201).send(ApiResponse.success(saved, buildMeta(req)));
    }
  );

  // GET /analytics/saved-reports
  fastify.get(
    '/analytics/saved-reports',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const reports = await uc.list();
      return reply.code(200).send(ApiResponse.success(reports, buildMeta(req)));
    }
  );

  // GET /analytics/saved-reports/:id/run
  fastify.get(
    '/analytics/saved-reports/:id/run',
    { preHandler: requirePermission('reports.read') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { id } = IdParamSchema.parse(req.params);
      const saved = await uc.findById(id);
      if (!saved) {
        return reply
          .code(404)
          .send({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Saved report not found' },
          });
      }

      const filters = saved.filters as Record<string, unknown>;

      const exportableTypes: ExportReport[] = [
        'inventory',
        'low-stock',
        'out-of-stock',
        'dead-stock',
        'abc-analysis',
        'xyz-analysis',
        'movements',
        'warehouse',
      ];

      const format = (filters.format as ExportFormat) || 'csv';

      if (exportableTypes.includes(saved.reportType as ExportReport)) {
        const { buffer, filename, mimeType } = await exportUC.execute({
          report: saved.reportType as ExportReport,
          format,
          filters: {
            from: filters.from as string | undefined,
            to: filters.to as string | undefined,
            warehouseId: filters.warehouseId as string | undefined,
            categoryId: filters.categoryId as string | undefined,
          },
        });

        await uc.touchLastRunAt(id);
        return reply
          .header('Content-Type', mimeType)
          .header('Content-Disposition', `attachment; filename="${filename}"`)
          .send(buffer);
      }

      await uc.touchLastRunAt(id);
      return reply.code(200).send(
        ApiResponse.success(
          {
            reportType: saved.reportType,
            filters: saved.filters,
            _note: 'Re-run result: use the corresponding /analytics/* endpoint with these filters.',
          },
          buildMeta(req)
        )
      );
    }
  );

  // DELETE /analytics/saved-reports/:id
  fastify.delete(
    '/analytics/saved-reports/:id',
    { preHandler: requirePermission('reports.write') },
    async (req: FastifyRequest, reply: FastifyReply) => {
      const { id } = IdParamSchema.parse(req.params);
      const existing = await uc.findById(id);
      if (!existing) {
        return reply
          .code(404)
          .send({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Saved report not found' },
          });
      }
      await uc.delete(id);
      return reply.code(204).send();
    }
  );
}

export default fp(savedReportsRoutes, { name: 'saved-reports-routes' });
