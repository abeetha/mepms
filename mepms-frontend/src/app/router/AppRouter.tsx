import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../../shared/components/layout/AppShell';
import { LoadingSkeleton } from '../../shared/components/ui/LoadingSkeleton';
import { DashboardPage } from '../../features/dashboard/pages/DashboardPage';
import { ForbiddenPage } from '../../features/common/pages/ForbiddenPage';
import { PermissionGuard } from '../../features/auth/components/PermissionGuard';
import { ProtectedRoute } from '../../features/auth/components/ProtectedRoute';
import { LoginPage } from '../../features/auth/pages/LoginPage';
import { PERMISSIONS } from '../../features/auth/permissions';

const UsersPage = lazy(() =>
  import('../../features/users/pages/UsersPage').then((mod) => ({
    default: mod.UsersPage,
  })),
);
const RolesPage = lazy(() =>
  import('../../features/roles/pages/RolesPage').then((mod) => ({
    default: mod.RolesPage,
  })),
);
const AuditLogsPage = lazy(() =>
  import('../../features/audit/pages/AuditLogsPage').then((mod) => ({
    default: mod.AuditLogsPage,
  })),
);
const UnitsOfMeasurementPage = lazy(() =>
  import('../../features/referenceData/pages/UnitsOfMeasurementPage').then((mod) => ({
    default: mod.UnitsOfMeasurementPage,
  })),
);
const ProductCategoriesPage = lazy(() =>
  import('../../features/referenceData/pages/ProductCategoriesPage').then((mod) => ({
    default: mod.ProductCategoriesPage,
  })),
);
const MaterialCategoriesPage = lazy(() =>
  import('../../features/referenceData/pages/MaterialCategoriesPage').then((mod) => ({
    default: mod.MaterialCategoriesPage,
  })),
);
const ColorsPage = lazy(() =>
  import('../../features/referenceData/pages/ColorsPage').then((mod) => ({
    default: mod.ColorsPage,
  })),
);
const SizesPage = lazy(() =>
  import('../../features/referenceData/pages/SizesPage').then((mod) => ({
    default: mod.SizesPage,
  })),
);
const ModulePlaceholderPage = lazy(() =>
  import('../../features/common/pages/ModulePlaceholderPage').then((mod) => ({
    default: mod.ModulePlaceholderPage,
  })),
);

function RouteSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingSkeleton variant="cards" rows={3} />}>{children}</Suspense>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route
            path="/buyers"
            element={
              <PermissionGuard permission={PERMISSIONS.BUYER_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Buyer Management"
                    phase="Phase 2"
                    description="Manage garment buyers, payment terms, and contacts."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/styles"
            element={
              <PermissionGuard permission={PERMISSIONS.STYLE_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Style Management"
                    phase="Phase 2"
                    description="Manage garment styles, categories, seasons, and SMV."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/materials"
            element={
              <PermissionGuard permission={PERMISSIONS.MATERIAL_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Material Catalog"
                    phase="Phase 2"
                    description="Manage fabrics, trims, accessories, UoM, and reorder thresholds."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/units-of-measurement"
            element={
              <PermissionGuard permission={PERMISSIONS.MASTER_DATA_READ}>
                <RouteSuspense>
                  <UnitsOfMeasurementPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/product-categories"
            element={
              <PermissionGuard permission={PERMISSIONS.MASTER_DATA_READ}>
                <RouteSuspense>
                  <ProductCategoriesPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/material-categories"
            element={
              <PermissionGuard permission={PERMISSIONS.MASTER_DATA_READ}>
                <RouteSuspense>
                  <MaterialCategoriesPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/colors"
            element={
              <PermissionGuard permission={PERMISSIONS.MASTER_DATA_READ}>
                <RouteSuspense>
                  <ColorsPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/sizes"
            element={
              <PermissionGuard permission={PERMISSIONS.MASTER_DATA_READ}>
                <RouteSuspense>
                  <SizesPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/orders"
            element={
              <PermissionGuard permission={PERMISSIONS.ORDER_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Customer Orders"
                    phase="Phase 3"
                    description="Manage buyer POs with color and size-ratio breakdowns."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/bom"
            element={
              <PermissionGuard permission={PERMISSIONS.BOM_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Bill of Materials & MRP"
                    phase="Phase 3"
                    description="Define versioned BOMs with wastage allowances and run material requirement planning."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/inventory"
            element={
              <PermissionGuard permission={PERMISSIONS.INVENTORY_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Inventory Management"
                    phase="Phase 4"
                    description="Track GRNs, stock reservations, issues, returns, and immutable stock ledgers."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/planning"
            element={
              <PermissionGuard permission={PERMISSIONS.PLANNING_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Production Planning"
                    phase="Phase 5"
                    description="Allocate customer order lines to sewing lines based on SMV and line capacity."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/cutting"
            element={
              <PermissionGuard permission={PERMISSIONS.CUTTING_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Cutting Management"
                    phase="Phase 5"
                    description="Record cut orders, fabric usage variance, and numbered cut bundles."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/sewing"
            element={
              <PermissionGuard permission={PERMISSIONS.SEWING_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Sewing Management"
                    phase="Phase 5"
                    description="Track daily sewing outputs, line WIP, and SMV efficiency."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/quality"
            element={
              <PermissionGuard permission={PERMISSIONS.QC_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Quality Control"
                    phase="Phase 6"
                    description="Record inline, end-line, and final AQL inspections, defects, DHU, and rework."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/finished-goods"
            element={
              <PermissionGuard permission={PERMISSIONS.FG_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Finished Goods"
                    phase="Phase 6"
                    description="Receive QC-passed garments, pack cartons, and manage FG stock."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/shipments"
            element={
              <PermissionGuard permission={PERMISSIONS.SHIPMENT_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Shipment Management"
                    phase="Phase 6"
                    description="Manage partial and full dispatches, packing lists, and delivery confirmation."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/reports"
            element={
              <PermissionGuard permission={PERMISSIONS.REPORT_READ}>
                <RouteSuspense>
                  <ModulePlaceholderPage
                    title="Reporting & Analytics"
                    phase="Phase 7"
                    description="Executive dashboards, order progress, line efficiency, DHU pareto, and valuation."
                  />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/users"
            element={
              <PermissionGuard permission={PERMISSIONS.USER_READ}>
                <RouteSuspense>
                  <UsersPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/roles"
            element={
              <PermissionGuard permission={PERMISSIONS.ROLE_READ}>
                <RouteSuspense>
                  <RolesPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <PermissionGuard permission={PERMISSIONS.AUDIT_READ}>
                <RouteSuspense>
                  <AuditLogsPage />
                </RouteSuspense>
              </PermissionGuard>
            }
          />
          <Route path="/forbidden" element={<ForbiddenPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
