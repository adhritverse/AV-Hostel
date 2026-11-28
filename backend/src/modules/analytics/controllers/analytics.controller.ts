import { Request, Response } from 'express';
import { AnalyticsService } from '../services/analytics.service';
import { ReportExportService } from '../services/report-export.service';
import { METRIC_CATALOG } from '../services/metric-catalog';
import { sendSuccess, sendError } from '../../../shared/response';
import { ROLE_KEYS, UserAuthorizationContext } from '../../../authorization/types';
import { AnalyticsQueryInput, ExportReportQueryInput } from '../validation/analytics.validation';

export class AnalyticsController {
  /**
   * GET /api/v1/analytics/catalog
   * Returns authoritative metric definitions and calculations.
   */
  public static async getMetricCatalog(req: Request, res: Response): Promise<void> {
    sendSuccess(res, { catalog: METRIC_CATALOG, totalMetrics: METRIC_CATALOG.length });
  }

  /**
   * GET /api/v1/analytics/overview
   * Role-adaptive analytics endpoint dispatching to the active role's scope.
   */
  public static async getOverview(req: Request, res: Response): Promise<void> {
    const userContext = req.userContext as UserAuthorizationContext;
    const query = req.query as unknown as AnalyticsQueryInput;

    try {
      switch (userContext.activeRole) {
        case ROLE_KEYS.SUPER_ADMIN: {
          const data = await AnalyticsService.getSuperAdminAnalytics(query);
          sendSuccess(res, data);
          return;
        }

        case ROLE_KEYS.PLATFORM_MANAGER: {
          const data = await AnalyticsService.getPlatformManagerAnalytics(userContext, query);
          sendSuccess(res, data);
          return;
        }

        case ROLE_KEYS.HOSTEL_OWNER: {
          const data = await AnalyticsService.getOwnerAnalytics(userContext, query);
          sendSuccess(res, data);
          return;
        }

        case ROLE_KEYS.PROPERTY_MANAGER_WARDEN: {
          const data = await AnalyticsService.getWardenAnalytics(userContext, query);
          sendSuccess(res, data);
          return;
        }

        case ROLE_KEYS.STUDENT_TENANT: {
          const data = await AnalyticsService.getStudentAnalytics(userContext);
          sendSuccess(res, data);
          return;
        }

        default:
          sendError(res, 'FORBIDDEN', 'Role is not authorized to access analytics.', 403);
          return;
      }
    } catch (err: any) {
      sendError(res, 'ANALYTICS_AGGREGATION_FAILED', err.message || 'Failed to aggregate analytics', 500);
    }
  }

  /**
   * GET /api/v1/analytics/export
   * Download CSV or structured report.
   */
  public static async exportReport(req: Request, res: Response): Promise<void> {
    const userContext = req.userContext as UserAuthorizationContext;
    const query = req.query as unknown as ExportReportQueryInput;

    try {
      const report = await ReportExportService.generateReport(userContext, query);

      if (query.format === 'json') {
        sendSuccess(res, report.data);
        return;
      }

      res.setHeader('Content-Type', report.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
      res.status(200).send(report.data);
    } catch (err: any) {
      if (err.message?.startsWith('FORBIDDEN')) {
        sendError(res, 'FORBIDDEN', err.message, 403);
        return;
      }
      sendError(res, 'REPORT_EXPORT_FAILED', err.message || 'Failed to export report', 500);
    }
  }
}
