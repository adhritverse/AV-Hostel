import { Router } from 'express';
import { requireAuth } from '../../../middleware/auth';
import { loadUserContextMiddleware, requirePermission } from '../../../authorization/middleware';
import { validate } from '../../../middleware/validate';
import { SYSTEM_PERMISSIONS } from '../../../authorization/permissions';
import { AnalyticsController } from '../controllers/analytics.controller';
import {
  analyticsQuerySchema,
  exportReportQuerySchema,
} from '../validation/analytics.validation';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);
analyticsRouter.use(loadUserContextMiddleware);

// 1. Metric catalog (Open to authenticated roles with REPORTS_VIEW)
analyticsRouter.get(
  '/catalog',
  requirePermission(SYSTEM_PERMISSIONS.REPORTS_VIEW),
  AnalyticsController.getMetricCatalog
);

// 2. Role-adaptive analytics overview
analyticsRouter.get(
  '/overview',
  requirePermission(SYSTEM_PERMISSIONS.REPORTS_VIEW),
  validate({ query: analyticsQuerySchema }),
  AnalyticsController.getOverview
);

// 3. Export downloadable report
analyticsRouter.get(
  '/export',
  requirePermission(SYSTEM_PERMISSIONS.REPORTS_VIEW),
  validate({ query: exportReportQuerySchema }),
  AnalyticsController.exportReport
);
