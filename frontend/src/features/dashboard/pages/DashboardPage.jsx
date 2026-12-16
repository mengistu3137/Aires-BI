import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDashboard } from "../hooks/useDashboard.js";
import { useAuth } from "@/hooks/useAuth.js";
import { DashboardHeader } from "../components/DashboardHeader.jsx";
import { SurveyPeriodSelector } from "@/features/survey/components/SurveyPeriodSelector.jsx";
import { ActiveSurveyPeriodCard } from "../components/ActiveSurveyPeriodCard.jsx";
import { DashboardKpiGrid } from "../components/DashboardKpiGrid.jsx";
import { AssignmentProgressCard } from "../components/AssignmentProgressCard.jsx";
import { AuditProgressCard } from "../components/AuditProgressCard.jsx";
import { ObservationSummaryCard } from "../components/ObservationSummaryCard.jsx";
import { PriceActionSummaryCard } from "../components/PriceActionSummaryCard.jsx";
import { AlertSeverityCard } from "../components/AlertSeverityCard.jsx";
import { RecentAlertsList } from "../components/RecentAlertsList.jsx";
import { PriceIndexTrendCard } from "../components/PriceIndexTrendCard.jsx";
import { DashboardSectionError } from "../components/DashboardSectionError.jsx";
import { IntelligenceReportModal } from "../components/IntelligenceReportModal.jsx";
import { hasPermission, PERMISSIONS } from "@/permissions/permissions.js";

export const DashboardPage = () => {
  const { role } = useAuth();
  const isAuditor = role === "FIELD_AUDITOR";
  const [permissionTick, setPermissionTick] = useState(0);
  const canGenerateReport = useMemo(
    () => hasPermission(role, PERMISSIONS.GENERATE_INTELLIGENCE_REPORT),
    [role, permissionTick],
  );
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    const refresh = () => setPermissionTick((n) => n + 1);
    window.addEventListener("permissions_updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("permissions_updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const [searchParams, setSearchParams] = useSearchParams();

  const surveyPeriodId = searchParams.get("surveyPeriodId") || "";

  const params = useMemo(() => ({ surveyPeriodId: surveyPeriodId || undefined }), [surveyPeriodId]);

  const { data: dashboard, isLoading, isError, error, refetch } = useDashboard(params);

  const handlePeriodChange = (val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set("surveyPeriodId", val);
    else next.delete("surveyPeriodId");
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <DashboardHeader roleScope={role} />
        <SurveyPeriodSelector value={surveyPeriodId} onChange={handlePeriodChange} />
      </div>

      {canGenerateReport && (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-black text-slate-900">Competitor price intelligence report</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Build the benchmark dashboard from a survey period, add the field notes, preview it, then download PDF or Word.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="cursor-pointer rounded-xl bg-[#A41821] px-4 py-2.5 text-xs font-bold text-white"
          >
            Generate report
          </button>
        </div>
      )}

      {reportOpen && <IntelligenceReportModal onClose={() => setReportOpen(false)} />}

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#A41821] border-t-transparent" />
        </div>
      )}

      {/* Error */}
      {isError && <DashboardSectionError message={error?.message} onRetry={() => refetch()} />}

      {/* Content */}
      {!isLoading && !isError && dashboard && (
        <>
          {/* Active survey period */}
          <ActiveSurveyPeriodCard surveyPeriod={dashboard.scope?.surveyPeriod} />

          {/* KPI grid */}
          <DashboardKpiGrid dashboard={dashboard} isAuditor={isAuditor} />

          {/* Field progress */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AssignmentProgressCard assignments={dashboard.assignments} />
            <AuditProgressCard audits={dashboard.audits} />
          </div>

          {/* Observation summary (management focus; still useful for auditor) */}
          <ObservationSummaryCard observations={dashboard.observations} />

          {/* Pricing intelligence — management only */}
          {!isAuditor && (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <PriceActionSummaryCard analysis={dashboard.analysis} />
                <AlertSeverityCard alerts={dashboard.alerts} />
              </div>

              {dashboard.recentAlerts?.length > 0 && (
                <RecentAlertsList recentAlerts={dashboard.recentAlerts} />
              )}

              {dashboard.priceTrend?.length > 0 && (
                <PriceIndexTrendCard priceTrend={dashboard.priceTrend} />
              )}
            </>
          )}

          {/* Auditor-only: sync guidance is handled inside Observation module */}
          {isAuditor && dashboard.recentAlerts?.length > 0 && (
            <RecentAlertsList recentAlerts={dashboard.recentAlerts} />
          )}
        </>
      )}
    </div>
  );
};
